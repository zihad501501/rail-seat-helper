package com.bdrailway.seathelper;

import android.annotation.SuppressLint;
import android.app.AlarmManager;
import android.app.DownloadManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.MutableContextWrapper;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;

/**
 * Runs the extension's own code inside the app. It outlives the screen, so a booking carries on while the
 * phone is locked or another app is open. Everything here happens on the main thread unless marked otherwise.
 */
final class Engine {
    static final String SITE = "https://eticket.railway.gov.bd";
    private static final String LOCAL_HOST = "rail-seat-helper.invalid"; // Never a real address. Served from the app's files.
    private static final String LOCAL = "https://" + LOCAL_HOST;
    private static final String TAG = "RailSeatHelper";
    private static final String ALERTS = "alerts";
    private static final String STATUS = "status";
    private static final String PAYMENT = "seat-helper-payment";
    private static final long HELD_MS = 20 * 60_000; // How long to stay running for payment.
    // All that a railway page may read, write or hear about.
    private static final Set<String> PAGE_KEYS = new HashSet<>(Arrays.asList("trains", "seatMaps"));
    private static final Set<String> PAGE_NEWS = new HashSet<>(Arrays.asList("run", "plan", "ways"));

    /** A fake railway site, only in test builds. */
    interface StandIn {
        WebResourceResponse answer(WebResourceRequest request);

        Object control(String method, JSONArray args) throws Exception;
    }

    interface Host {
        void refresh();

        void restarted();
    }

    private static final class Tab {
        final int id;
        final WebView view;
        WebMessagePort port;

        Tab(int id, WebView view) {
            this.id = id;
            this.view = view;
        }
    }

    static StandIn standIn;
    private static Engine instance;

    private final Context context;
    private final SharedPreferences store;
    private final CredentialVault vault;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final NotificationManager notices;
    private final PowerManager.WakeLock working;
    private final PowerManager.WakeLock brief;
    private final Map<Integer, Tab> tabs = new LinkedHashMap<>();
    private final List<String> early = new ArrayList<>(); // Events from before the background page was ready.
    private final String pageCode;
    private final WebView background;
    private final WebView app;
    private final Stage stage;
    private Host host;
    private boolean ready;
    private boolean dead;
    private boolean busy;
    private boolean screenOn;
    private int shown; // A tab id, or 0 for the app's own page.
    private int railwayTab; // The railway tab looked at last.
    private int nextTab = (int) (System.currentTimeMillis() / 1000 % 1_000_000_000); // Never repeats an id from an earlier start.

    static Engine get(Context context) {
        if (instance == null) instance = new Engine(context.getApplicationContext());
        return instance;
    }

    static boolean isRunning() {
        return instance != null;
    }

    /** Whether a booking, or the search for an opening time, should carry on after the app was closed. */
    static boolean hasWork(Context context) {
        SharedPreferences store = context.getSharedPreferences("state", Context.MODE_PRIVATE);
        String status = read(store, "run").optString("status");
        return status.equals("armed") || status.equals("watching") || read(store, "watch").optBoolean("on");
    }

    private Engine(Context context) {
        this.context = context;
        store = context.getSharedPreferences("state", Context.MODE_PRIVATE);
        vault = new CredentialVault(context);
        notices = context.getSystemService(NotificationManager.class);
        NotificationChannel alerts = new NotificationChannel(ALERTS, "Payment and sign-in alerts", NotificationManager.IMPORTANCE_HIGH);
        alerts.enableVibration(true);
        notices.createNotificationChannel(alerts);
        notices.createNotificationChannel(new NotificationChannel(STATUS, "Booking in progress", NotificationManager.IMPORTANCE_LOW));
        PowerManager power = context.getSystemService(PowerManager.class);
        working = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, TAG + ":opening");
        brief = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, TAG + ":brief");
        working.setReferenceCounted(false);
        brief.setReferenceCounted(false);
        pageCode = asset("page-shim.js").replace("/*CODE*/", asset("src/core.js") + "\n" + asset("src/content.js"));

        stage = new Stage(context);
        background = localPage("/background.html");
        app = localPage("/src/popup.html");
    }

    // ---------- What the screen shows ----------

    void attach(Host screen) {
        host = screen;
    }

    void detach(Host screen) {
        if (host == screen) host = null;
        CookieManager.getInstance().flush();
    }

    WebView view() {
        Tab tab = tabs.get(shown);
        return tab == null ? app : tab.view;
    }

    boolean showsRailway() {
        return tabs.containsKey(shown);
    }

    boolean keepsScreenOn() {
        return screenOn;
    }

    boolean isArmed() {
        return read(store, "run").optString("status").equals("armed");
    }

    boolean isBooking() {
        return Arrays.asList("armed", "watching", "held").contains(read(store, "run").optString("status"));
    }

    void showApp() {
        show(0);
    }

    void showRailway() {
        if (tabs.containsKey(railwayTab)) show(railwayTab);
        else newTab(true).view.loadUrl(SITE + "/");
    }

    private void show(int id) {
        shown = id;
        if (id != 0) railwayTab = id;
        if (host != null) host.refresh();
    }

    void noticeTapped(String id) {
        unnotify(id);
        tell("clicked", id);
    }

    void alarmRang(String name) {
        tell("alarm", name);
    }

    void stayAwake(long ms) {
        brief.acquire(ms);
    }

    // ---------- Web pages ----------

    @SuppressLint("SetJavaScriptEnabled")
    private WebView newView() {
        WebView view = new WebView(new MutableContextWrapper(context));
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        view.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        view.setWebChromeClient(new WebChromeClient());
        // A page with no size would think nothing on it can be seen.
        DisplayMetrics screen = context.getResources().getDisplayMetrics();
        view.measure(View.MeasureSpec.makeMeasureSpec(screen.widthPixels, View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(screen.heightPixels, View.MeasureSpec.EXACTLY));
        view.layout(0, 0, screen.widthPixels, screen.heightPixels);
        return view;
    }

    private final class Native {
        @JavascriptInterface
        public String call(String method, String args) { // Not on the main thread.
            JSONObject reply = new JSONObject();
            try {
                reply.put("value", Engine.this.call(method, new JSONArray(args)));
            } catch (Exception e) {
                Throwable cause = e.getCause() == null ? e : e.getCause();
                put(reply, "error", String.valueOf(cause.getMessage()));
            }
            return reply.toString();
        }
    }

    private WebView localPage(String path) {
        WebView view = newView();
        view.addJavascriptInterface(new Native(), "RailNative");
        view.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                return true; // These two pages never go anywhere else.
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                return LOCAL_HOST.equals(request.getUrl().getHost()) ? localFile(request.getUrl().getPath()) : missing();
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                return crashed();
            }
        });
        view.loadUrl(LOCAL + path);
        return view;
    }

    private Tab newTab(boolean active) {
        WebView view = newView();
        Tab tab = new Tab(++nextTab, view);
        WebSettings settings = view.getSettings();
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(view, true); // Security checks and payment pages use them.
        view.setDownloadListener((url, agent, disposition, type, size) -> download(url, agent, disposition, type));
        view.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                String scheme = String.valueOf(request.getUrl().getScheme());
                if (Arrays.asList("https", "http", "about").contains(scheme)) return false;
                // Payment apps such as bKash, and only from the page the person is looking at.
                if (request.isForMainFrame() && tab.id == shown && host != null) openOutside(v, request.getUrl().toString());
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                return standIn == null ? null : standIn.answer(request);
            }

            @Override
            public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
                closePort(tab);
            }

            @Override
            public void onPageCommitVisible(WebView v, String url) {
                enter(tab);
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                enter(tab);
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                return crashed();
            }
        });
        for (Tab old : new ArrayList<>(tabs.values())) if (!isNeeded(old.id)) close(old);
        tabs.put(tab.id, tab);
        stage.add(view);
        if (active) show(tab.id);
        return tab;
    }

    private boolean isNeeded(int id) {
        if (id == railwayTab || read(store, "watch").optInt("tabId") == id) return true;
        if (String.valueOf(id).equals(store.getString("earlyLoginTabId", ""))) return true;
        for (String name : new String[] {"run", "plan", "ways"}) {
            JSONObject job = read(store, name);
            boolean going = Arrays.asList("armed", "watching", "held", "reading").contains(job.optString("status"));
            if (going && job.optInt("tabId") == id) return true;
        }
        return false;
    }

    private void close(Tab tab) {
        tabs.remove(tab.id);
        closePort(tab);
        if (shown == tab.id) show(0);
        destroy(tab.view);
    }

    /** Takes back a page that is leaving the phone's screen. */
    void putAway(WebView view) {
        stage.add(view);
    }

    private static void destroy(WebView view) {
        if (view.getParent() instanceof ViewGroup) ((ViewGroup) view.getParent()).removeView(view);
        view.destroy();
    }

    /** The phone's web engine stopped, which takes every page with it. Starts again and picks up the booking. */
    private boolean crashed() {
        if (dead) return true;
        dead = true;
        Log.w(TAG, "The web engine stopped. Starting again.");
        main.post(() -> {
            for (Tab tab : tabs.values()) destroy(tab.view);
            destroy(app);
            destroy(background);
            stage.close();
            if (working.isHeld()) working.release();
            instance = null;
            Host screen = host;
            if (screen != null || hasWork(context)) get(context);
            if (screen != null) screen.restarted();
        });
        return true;
    }

    private static boolean isSite(String url) {
        Uri uri = Uri.parse(String.valueOf(url));
        return "https".equals(uri.getScheme()) && "eticket.railway.gov.bd".equals(uri.getEncodedAuthority());
    }

    /**
     * Adds the booking code to a railway page. The channel is handed over with the site's address on it, and Android
     * only delivers it to the main page of exactly that site.
     */
    private void enter(Tab tab) {
        if (!isSite(tab.view.getUrl())) return;
        String token = UUID.randomUUID().toString();
        tab.view.evaluateJavascript(pageCode.replace("/*TOKEN*/", token), (added) -> {
            if (!"true".equals(added) || tabs.get(tab.id) != tab) return;
            closePort(tab);
            WebMessagePort[] ends = tab.view.createWebMessageChannel();
            tab.port = ends[0];
            ends[0].setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                @Override
                public void onMessage(WebMessagePort port, WebMessage message) {
                    if (tab.port == ends[0]) fromPage(tab, message.getData());
                }
            }, main);
            tab.view.postWebMessage(new WebMessage(token, new WebMessagePort[] {ends[1]}), Uri.parse(SITE));
        });
    }

    private static void closePort(Tab tab) {
        if (tab.port != null) tab.port.close();
        tab.port = null;
    }

    private void fromPage(Tab tab, String data) {
        try {
            JSONObject ask = new JSONObject(data);
            int id = ask.getInt("id");
            switch (ask.getString("kind")) {
                case "send":
                    JSONObject sender = new JSONObject().put("url", SITE + "/").put("tab", new JSONObject().put("id", tab.id));
                    tell("message", new JSONObject().put("key", tab.id + ":" + id).put("msg", ask.get("value")).put("sender", sender));
                    return;
                case "get":
                    JSONArray wanted = ask.getJSONArray("value");
                    JSONArray keys = new JSONArray();
                    for (int i = 0; i < wanted.length(); i++) if (PAGE_KEYS.contains(wanted.getString(i))) keys.put(wanted.getString(i));
                    toPage(tab, new JSONObject().put("id", id).put("result", load(keys)));
                    return;
                case "set":
                    JSONObject items = ask.getJSONObject("value");
                    for (String key : names(items)) if (!PAGE_KEYS.contains(key)) items.remove(key);
                    save(items);
                    toPage(tab, new JSONObject().put("id", id));
                    return;
                default:
            }
        } catch (JSONException e) {
            Log.w(TAG, "Ignored a message from the page: " + e.getMessage());
        }
    }

    private static void toPage(Tab tab, JSONObject message) {
        if (tab != null && tab.port != null) tab.port.postMessage(new WebMessage(message.toString()));
    }

    private void openOutside(WebView view, String url) {
        try {
            Intent intent = Intent.parseUri(url, Intent.URI_INTENT_SCHEME);
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            intent.setComponent(null);
            intent.setSelector(null);
            intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            String instead = intent.getStringExtra("browser_fallback_url");
            try {
                context.startActivity(intent);
            } catch (Exception e) {
                if (instead != null && instead.startsWith("https://")) view.loadUrl(instead);
                else toast("No app on this phone can open that payment link. Choose another way to pay.");
            }
        } catch (Exception e) {
            toast("That link could not be opened.");
        }
    }

    private void download(String url, String agent, String disposition, String type) {
        if (!url.startsWith("https://")) {
            toast("This file can't be saved from here. Open the railway site in your browser to save it.");
            return;
        }
        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
        String cookies = CookieManager.getInstance().getCookie(url);
        if (cookies != null) request.addRequestHeader("Cookie", cookies);
        request.addRequestHeader("User-Agent", agent);
        request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        String name = URLUtil.guessFileName(url, disposition, type);
        try {
            if (Build.VERSION.SDK_INT >= 29) request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
            else request.setDestinationInExternalFilesDir(context, Environment.DIRECTORY_DOWNLOADS, name);
            context.getSystemService(DownloadManager.class).enqueue(request);
            toast("Saving " + name);
        } catch (Exception e) {
            toast("The file could not be saved.");
        }
    }

    private void toast(String text) {
        Toast.makeText(context, text, Toast.LENGTH_LONG).show();
    }

    // ---------- Files ----------

    private byte[] bytes(String name) throws IOException {
        try (InputStream in = context.getAssets().open(name); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] part = new byte[16384];
            for (int n; (n = in.read(part)) > 0; ) out.write(part, 0, n);
            return out.toByteArray();
        }
    }

    private String asset(String name) {
        try {
            return new String(bytes(name), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private WebResourceResponse localFile(String path) {
        String type = path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" : "text/html";
        try {
            return new WebResourceResponse(type, "utf-8", new ByteArrayInputStream(bytes(path.substring(1))));
        } catch (IOException e) {
            return missing();
        }
    }

    static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    // ---------- Saved state ----------

    private static JSONObject read(SharedPreferences store, String key) {
        try {
            return new JSONObject(store.getString(key, "{}"));
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    private static List<String> names(JSONObject object) {
        List<String> names = new ArrayList<>();
        for (Iterator<String> i = object.keys(); i.hasNext(); ) names.add(i.next());
        return names;
    }

    private static void put(JSONObject object, String key, Object value) {
        try {
            object.put(key, value);
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    private static JSONObject object(String key, Object value) {
        JSONObject object = new JSONObject();
        put(object, key, value);
        return object;
    }

    /** As JSON, whatever it is: an object, a list, a word or a number. */
    private static String text(Object value) {
        String list = new JSONArray().put(value).toString();
        return list.substring(1, list.length() - 1);
    }

    private Object value(String key) throws JSONException {
        String text = store.getString(key, null);
        return text == null ? null : new JSONArray("[" + text + "]").get(0);
    }

    private synchronized JSONObject load(JSONArray keys) throws JSONException {
        JSONObject found = new JSONObject();
        for (int i = 0; i < keys.length(); i++) found.put(keys.getString(i), value(keys.getString(i)));
        return found;
    }

    private synchronized void save(JSONObject items) throws JSONException {
        JSONObject changes = new JSONObject();
        SharedPreferences.Editor editor = store.edit();
        for (String key : names(items)) {
            String text = text(items.get(key));
            if (text.equals(store.getString(key, null))) continue;
            changes.put(key, new JSONObject().put("oldValue", value(key)).put("newValue", items.get(key)));
            editor.putString(key, text);
        }
        editor.apply();
        if (changes.length() > 0) main.post(() -> changed(changes));
    }

    private synchronized void remove(JSONArray keys) throws JSONException {
        JSONObject changes = new JSONObject();
        SharedPreferences.Editor editor = store.edit();
        for (int i = 0; i < keys.length(); i++) {
            String key = keys.getString(i);
            if (!store.contains(key)) continue;
            changes.put(key, new JSONObject().put("oldValue", value(key)));
            editor.remove(key);
        }
        editor.apply();
        if (changes.length() > 0) main.post(() -> changed(changes));
    }

    private void changed(JSONObject changes) {
        if (dead) return;
        tell("changed", changes);
        app.evaluateJavascript(script("changed", changes), null);
        JSONObject news = new JSONObject();
        for (String key : names(changes)) if (PAGE_NEWS.contains(key)) put(news, key, changes.opt(key));
        if (news.length() > 0) for (Tab tab : tabs.values()) toPage(tab, object("change", news));
        review();
    }

    // ---------- Staying awake ----------

    boolean isBusy() {
        return busy;
    }

    private final Runnable reviewLater = this::review;

    /** Starts or stops the service that keeps the app running, to match what is going on. */
    private void review() {
        JSONObject run = read(store, "run");
        String status = run.optString("status");
        long held = status.equals("held") ? lastNews(run) + HELD_MS - System.currentTimeMillis() : 0;
        boolean now = status.equals("armed") || status.equals("watching") || held > 0 || read(store, "watch").optBoolean("on")
                || read(store, "plan").optString("status").equals("reading") || read(store, "ways").optString("status").equals("reading");
        main.removeCallbacks(reviewLater);
        if (held > 0) main.postDelayed(reviewLater, held + 1000);
        boolean start = now && !busy;
        busy = now;
        if (start) {
            try {
                RunService.start(context);
            } catch (Exception e) { // Android refuses when the app has been in the background for a while.
                Log.w(TAG, "Could not stay in front: " + e.getMessage());
                busy = false;
            }
        } else if (!now) {
            RunService.stop();
        } else if (notices.areNotificationsEnabled()) {
            notices.notify(RunService.ID, statusNotice());
        }
        if (host != null) host.refresh();
    }

    private static long lastNews(JSONObject run) {
        JSONArray log = run.optJSONArray("log");
        JSONArray last = log == null ? null : log.optJSONArray(log.length() - 1);
        return last == null ? 0 : last.optLong(0);
    }

    Notification statusNotice() {
        JSONObject run = read(store, "run");
        boolean booking = isBooking();
        return new Notification.Builder(context, STATUS)
                .setSmallIcon(R.drawable.ic_notify)
                .setContentTitle(booking ? run.optString("trip", "Booking") : "Reading the railway site")
                .setContentText(booking ? run.optString("message") : "Keeps going while you use other apps.")
                .setContentIntent(opens("status"))
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .build();
    }

    private void setAwake(String level) {
        screenOn = level.equals("display");
        // "system" needs nothing here: alarms wake the phone, so it may sleep until shortly before the opening.
        if (screenOn) working.acquire(90 * 60_000);
        else if (level.isEmpty() && working.isHeld()) working.release();
        if (host != null) host.refresh();
    }

    private void setAlarm(String name, long when) {
        Intent intent = new Intent(WakeReceiver.ALARM, Uri.parse("alarm:" + name), context, WakeReceiver.class).putExtra("name", name);
        PendingIntent ring = PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (when <= 0) alarms.cancel(ring);
        else if (Build.VERSION.SDK_INT >= 31 && !alarms.canScheduleExactAlarms()) alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, ring);
        // Ten minutes before the opening. An alarm clock is the one thing phones never delay.
        else if (name.equals("remind")) alarms.setAlarmClock(new AlarmManager.AlarmClockInfo(when, opens("status")), ring);
        else alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, ring);
    }

    // ---------- Alerts ----------

    private PendingIntent opens(String id) {
        Intent intent = new Intent(context, MainActivity.class).setData(Uri.parse("notice:" + id)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private void notify(String id, String title, String text) {
        stayAwake(60_000);
        if (!notices.areNotificationsEnabled()) {
            toast(title + ". Notifications are off for this app. Turn them on in the phone's settings.");
            return;
        }
        Notification.Builder notice = new Notification.Builder(context, ALERTS)
                .setSmallIcon(R.drawable.ic_notify)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setCategory(Notification.CATEGORY_ALARM)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(opens(id))
                .setAutoCancel(true);
        if (id.equals(PAYMENT)) notice.addAction(new Notification.Action.Builder(null, "Open and pay", opens(id)).build());
        notices.notify(id, 2, notice.build());
    }

    private void unnotify(String id) {
        notices.cancel(id, 2);
    }

    // ---------- Messages ----------

    /** Passes something to the background page, or keeps it until that page is ready. */
    private void tell(String event, Object detail) {
        if (ready) background.evaluateJavascript(script(event, detail), null);
        else early.add(script(event, detail));
    }

    private static String script(String event, Object detail) {
        return "window.RailEvents?." + event + "(" + text(detail) + ")";
    }

    private <T> T onMain(Callable<T> work) throws Exception {
        FutureTask<T> task = new FutureTask<>(() -> {
            if (dead) throw new IllegalStateException("Starting again.");
            return work.call();
        });
        main.post(task);
        return task.get(15, TimeUnit.SECONDS);
    }

    private Tab tab(int id) {
        Tab tab = tabs.get(id);
        if (tab == null) throw new IllegalArgumentException("No tab with id: " + id);
        return tab;
    }

    private JSONObject about(Tab tab) throws JSONException {
        return new JSONObject().put("id", tab.id).put("windowId", 1).put("active", host != null && shown == tab.id)
                .put("url", String.valueOf(tab.view.getUrl()));
    }

    /** What the two local pages can ask for, by the names in app-shim.js. Not on the main thread. */
    private Object call(String method, JSONArray args) throws Exception {
        switch (method) {
            case "ready":
                return onMain(() -> {
                    ready = true;
                    tell("startup", null);
                    for (String script : early) background.evaluateJavascript(script, null);
                    early.clear();
                    return null;
                });
            case "send":
                JSONObject message = new JSONObject().put("key", "app:" + args.getInt(0)).put("msg", args.get(1))
                        .put("sender", new JSONObject().put("url", LOCAL + "/src/popup.html"));
                return onMain(() -> {
                    tell("message", message);
                    return null;
                });
            case "reply":
                String[] key = args.getString(0).split(":");
                JSONObject reply = new JSONObject().put("id", Integer.parseInt(key[1])).put("result", args.get(1));
                return onMain(() -> {
                    if (key[0].equals("app")) app.evaluateJavascript(script("reply", reply), null);
                    else toPage(tabs.get(Integer.parseInt(key[0])), reply);
                    return null;
                });
            case "get":
                return load(args.isNull(0) ? new JSONArray(store.getAll().keySet()) : args.getJSONArray(0));
            case "set":
                save(args.getJSONObject(0));
                return null;
            case "remove":
                remove(args.getJSONArray(0));
                return null;
            case "alarm":
                setAlarm(args.getString(0), args.getLong(1));
                return null;
            case "awake":
                return onMain(() -> {
                    setAwake(args.getString(0));
                    return null;
                });
            case "tabCreate":
                return onMain(() -> about(newTab(args.getBoolean(0))));
            case "tabUpdate":
                return onMain(() -> {
                    Tab tab = tab(args.getInt(0));
                    if (isSite(args.getString(1))) tab.view.loadUrl(args.getString(1));
                    if (args.getBoolean(2)) show(tab.id);
                    return about(tab);
                });
            case "tabGet":
                return onMain(() -> about(tab(args.getInt(0))));
            case "tabRemove":
                return onMain(() -> {
                    Tab tab = tab(args.getInt(0));
                    close(tab);
                    tell("removed", tab.id);
                    return null;
                });
            case "tabSend":
                return onMain(() -> {
                    toPage(tab(args.getInt(0)), object("message", args.get(1)));
                    return null;
                });
            case "notify":
                return onMain(() -> {
                    notify(args.getString(0), args.getString(1), args.getString(2));
                    return null;
                });
            case "unnotify":
                unnotify(args.getString(0));
                return null;
            case "beep":
                stayAwake(30_000);
                Beeper.play(context, args.getBoolean(0));
                return null;
            case "vaultSave":
                return vault.save(args.getString(0), args.getString(1));
            case "vaultLoad":
                return vault.load();
            case "vaultStatus":
                return vault.status();
            case "vaultClear":
                return vault.clear();
            default:
                if (standIn != null) return standIn.control(method, args);
                throw new IllegalArgumentException("Unknown: " + method);
        }
    }
}
