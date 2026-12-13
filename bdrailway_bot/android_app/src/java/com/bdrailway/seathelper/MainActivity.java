package com.bdrailway.seathelper;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.MutableContextWrapper;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;

/** Two pages to switch between: the helper and the railway site. The engine owns both and outlives this screen. */
public final class MainActivity extends Activity implements Engine.Host {
    private Engine engine;
    private FrameLayout frame;
    private Button helper;
    private Button railway;
    private boolean visible;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        engine = Engine.get(this);
        frame = new FrameLayout(this);
        helper = button("Helper");
        railway = button("Railway site");
        helper.setOnClickListener((v) -> engine.showApp());
        railway.setOnClickListener((v) -> engine.showRailway());
        LinearLayout bar = new LinearLayout(this);
        bar.addView(helper, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        bar.addView(railway, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setBackgroundColor(getColor(R.color.bg));
        page.addView(frame, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        page.addView(bar);
        // Newer phones draw apps under the status bar, the buttons and the keyboard unless told otherwise.
        if (Build.VERSION.SDK_INT >= 30) {
            page.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets edge = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(edge.left, edge.top, edge.right, edge.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(page);
        if (saved != null) return;
        opened(getIntent());
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, 1);
    }

    private Button button(String text) {
        Button button = new Button(this, null, android.R.attr.borderlessButtonStyle);
        button.setText(text);
        button.setAllCaps(false);
        return button;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        opened(intent);
    }

    private void opened(Intent intent) {
        Uri notice = intent.getData();
        if (notice != null && "notice".equals(notice.getScheme()) && !notice.getSchemeSpecificPart().equals("status")) {
            engine.noticeTapped(notice.getSchemeSpecificPart());
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        visible = true;
        engine.attach(this);
        refresh();
    }

    @Override
    protected void onStop() {
        visible = false;
        engine.detach(this);
        letGo(); // So the pages live on when Android takes this screen away.
        super.onStop();
    }

    private void letGo() {
        if (frame.getChildCount() > 0) engine.putAway((WebView) frame.getChildAt(0));
    }

    @Override
    public void refresh() {
        if (!visible) return;
        WebView view = engine.view();
        if (frame.getChildAt(0) != view) {
            letGo();
            if (view.getParent() instanceof ViewGroup) ((ViewGroup) view.getParent()).removeView(view);
            ((MutableContextWrapper) view.getContext()).setBaseContext(this); // Lists and date pickers need a screen.
            frame.addView(view);
        }
        mark(helper, !engine.showsRailway());
        mark(railway, engine.showsRailway());
        if (engine.keepsScreenOn()) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (engine.isArmed()) askToKeepRunning();
    }

    private void mark(Button button, boolean chosen) {
        button.setTextColor(getColor(chosen ? R.color.accent : R.color.ink));
        button.setTypeface(null, chosen ? Typeface.BOLD : Typeface.NORMAL);
        button.setSelected(chosen);
    }

    /** Many phones close apps overnight to save battery. Asked once, the first time a booking is waiting. */
    @SuppressLint("BatteryLife")
    private void askToKeepRunning() {
        if (getPreferences(MODE_PRIVATE).getBoolean("asked", false)) return;
        getPreferences(MODE_PRIVATE).edit().putBoolean("asked", true).apply();
        if (getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName())) return;
        try {
            startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
        } catch (Exception e) {
            android.util.Log.w("RailSeatHelper", "This phone has no such screen.");
        }
    }

    @Override
    public void restarted() {
        frame.removeAllViews();
        engine = Engine.get(this);
        if (visible) engine.attach(this);
        refresh();
    }

    @Override
    public void onBackPressed() {
        if (!engine.showsRailway()) {
            moveTaskToBack(true);
        } else if (engine.view().canGoBack() && !engine.isBooking()) {
            engine.view().goBack();
        } else {
            engine.showApp(); // Going back on the railway page could lose held seats.
        }
    }
}
