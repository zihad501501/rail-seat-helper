package com.bdrailway.seathelper;

import android.app.Presentation;
import android.content.Context;
import android.content.MutableContextWrapper;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.os.Handler;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.FrameLayout;

/**
 * A private screen nobody sees, for railway pages that are not on the phone's own screen. A page in no window at all
 * counts as hidden: its timers slow right down and it stops drawing, and the booking would miss the opening.
 */
final class Stage {
    private final Context context;
    private VirtualDisplay display;
    private ImageReader pictures;
    private Presentation show;
    private FrameLayout floor;

    Stage(Context context) {
        this.context = context;
        try {
            build();
        } catch (RuntimeException e) { // Some phones may not allow it. Pages then work, but slowly while hidden.
            Log.w("RailSeatHelper", "No private screen: " + e.getMessage());
            close();
        }
    }

    private void build() {
        DisplayMetrics size = context.getResources().getDisplayMetrics();
        pictures = ImageReader.newInstance(size.widthPixels, size.heightPixels, PixelFormat.RGBA_8888, 2);
        pictures.setOnImageAvailableListener((reader) -> {
            try (Image unseen = reader.acquireLatestImage()) {
                // Taking each picture makes room for the next.
            }
        }, new Handler(Looper.getMainLooper()));
        display = context.getSystemService(DisplayManager.class).createVirtualDisplay(
                "railway-pages", size.widthPixels, size.heightPixels, size.densityDpi, pictures.getSurface(), 0);
        show = new Presentation(context, display.getDisplay());
        floor = new FrameLayout(show.getContext());
        show.setContentView(floor);
        show.show();
    }

    void add(WebView page) {
        if (floor != null && page.getParent() == floor) return;
        if (page.getParent() instanceof ViewGroup) ((ViewGroup) page.getParent()).removeView(page);
        ((MutableContextWrapper) page.getContext()).setBaseContext(context);
        if (floor != null) floor.addView(page);
    }

    void close() {
        floor = null;
        if (show != null) show.dismiss();
        if (display != null) display.release();
        if (pictures != null) pictures.close();
    }
}
