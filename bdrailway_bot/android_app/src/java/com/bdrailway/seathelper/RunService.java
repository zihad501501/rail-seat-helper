package com.bdrailway.seathelper;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.IBinder;

/** Keeps the app running while a booking waits, looks for seats or holds them. */
public final class RunService extends Service {
    static final int ID = 1;
    private static RunService running;

    static void start(Context context) {
        context.startForegroundService(new Intent(context, RunService.class));
    }

    static void stop() {
        if (running != null) running.stopSelf(); // Otherwise onStartCommand is still to come, and checks for itself.
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Engine engine = Engine.get(this); // After Android closed the app, this sets the booking up again.
        startForeground(ID, engine.statusNotice());
        running = this;
        if (!engine.isBusy() && !Engine.hasWork(this)) stopSelf();
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = null;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
