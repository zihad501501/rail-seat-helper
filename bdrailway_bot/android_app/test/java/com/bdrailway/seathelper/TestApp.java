package com.bdrailway.seathelper;

import android.app.Application;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;

import org.json.JSONArray;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Collections;

/** Only in test builds: answers for the railway site with the fake one, and blocks every other address. */
public final class TestApp extends Application implements Engine.StandIn {
    private volatile String world;
    private String page;
    private final JSONArray searches = new JSONArray();

    @Override
    public void onCreate() {
        super.onCreate();
        WebView.setWebContentsDebuggingEnabled(true);
        Engine.standIn = this;
        world = getSharedPreferences("test", MODE_PRIVATE).getString("world", "{\"trips\":[],\"lost\":[],\"refused\":[]}");
        try (InputStream in = getAssets().open("fake_site.html")) {
            byte[] data = new byte[in.available()];
            int length = in.read(data);
            page = new String(data, 0, length, StandardCharsets.UTF_8);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @Override
    public WebResourceResponse answer(WebResourceRequest request) {
        if (!request.getUrl().toString().startsWith(Engine.SITE + "/")) return Engine.missing();
        String path = request.getUrl().getPath();
        if (path.startsWith("/booking/train/search")) {
            synchronized (searches) {
                searches.put(System.currentTimeMillis());
            }
        }
        byte[] body = path.equals("/favicon.ico") ? new byte[0] : page.replace("__WORLD__", world).getBytes(StandardCharsets.UTF_8);
        String date = DateTimeFormatter.RFC_1123_DATE_TIME.format(ZonedDateTime.now(ZoneOffset.UTC));
        return new WebResourceResponse("text/html", "utf-8", 200, "OK", Collections.singletonMap("Date", date), new ByteArrayInputStream(body));
    }

    @Override
    public Object control(String method, JSONArray args) throws Exception {
        switch (method) {
            case "testWorld":
                world = args.getJSONObject(0).toString();
                getSharedPreferences("test", MODE_PRIVATE).edit().putString("world", world).commit();
                return null;
            case "testSearches":
                synchronized (searches) {
                    return new JSONArray(searches.toString());
                }
            default:
                throw new IllegalArgumentException("Unknown: " + method);
        }
    }
}
