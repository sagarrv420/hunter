package com.sagar.hunter;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Restores pending reminders after the phone restarts. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(i.getAction())) ReminderReceiver.rescheduleAll(c);
    }
}
