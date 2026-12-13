package com.bdrailway.seathelper;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Alarms the booking set for itself, and a restart of the phone or an update of the app. */
public final class WakeReceiver extends BroadcastReceiver {
    static final String ALARM = "com.bdrailway.seathelper.ALARM";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (ALARM.equals(intent.getAction())) {
            // If Android had closed the app, starting it again sets the booking up afresh, alarms included.
            boolean wasRunning = Engine.isRunning();
            Engine engine = Engine.get(context);
            engine.stayAwake(60_000);
            if (wasRunning) engine.alarmRang(intent.getStringExtra("name"));
        } else if (Engine.hasWork(context)) {
            Engine.get(context).stayAwake(60_000);
        }
    }
}
