package com.sagar.hunter;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;

import org.json.JSONObject;

import java.util.Iterator;

/** Native reminders: scheduled with AlarmManager, shown as notifications, restored after reboot. */
public class ReminderReceiver extends BroadcastReceiver {
    static final String CHANNEL = "hunter_reminders";
    static final String PREFS = "hunter_reminders";

    static void ensureChannel(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Reminders", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("HUNTER task reminders");
        ch.enableVibration(true);
        ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
        nm.createNotificationChannel(ch);
    }

    static PendingIntent pi(Context c, String rid, String title, String text) {
        Intent i = new Intent(c, ReminderReceiver.class)
                .putExtra("rid", rid).putExtra("title", title).putExtra("text", text);
        return PendingIntent.getBroadcast(c, rid.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void schedule(Context c, String rid, long at, String title, String text) { schedule(c, rid, at, title, text, false); }

    /** Repeats every day at the same time when daily is true (expense reminder). Returns true if the alarm is exact. */
    static boolean schedule(Context c, String rid, long at, String title, String text, boolean daily) {
        if (rid == null || rid.isEmpty()) return false;
        if (daily) while (at <= System.currentTimeMillis()) at += 86400000L;
        if (at <= System.currentTimeMillis()) return false;
        try {
            JSONObject o = new JSONObject();
            o.put("at", at); o.put("title", title); o.put("text", text); o.put("daily", daily);
            c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(rid, o.toString()).apply();
        } catch (Exception ignored) { }
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent p = pi(c, rid, title, text);
        boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        try {
            if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
        } catch (SecurityException e) {
            exact = false;
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
        }
        return exact;
    }

    static void cancel(Context c, String rid) {
        if (rid == null) return;
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(rid).apply();
        c.getSystemService(AlarmManager.class).cancel(pi(c, rid, "", ""));
    }

    static void rescheduleAll(Context c) {
        SharedPreferences sp = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        for (String rid : sp.getAll().keySet()) {
            try {
                JSONObject o = new JSONObject(sp.getString(rid, "{}"));
                long at = o.optLong("at");
                boolean daily = o.optBoolean("daily", false);
                if (daily || at > System.currentTimeMillis()) schedule(c, rid, at, o.optString("title"), o.optString("text"), daily);
                else sp.edit().remove(rid).apply();
            } catch (Exception ignored) { }
        }
    }

    static void show(Context c, int nid, String title, String text) {
        ensureChannel(c);
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent content = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(c, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle(title == null || title.isEmpty() ? "HUNTER" : title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setCategory(Notification.CATEGORY_REMINDER)
                .setContentIntent(content)
                .setAutoCancel(true)
                .build();
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm != null) nm.notify(nid, n);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        String rid = i.getStringExtra("rid");
        if (rid != null) {
            SharedPreferences sp = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            JSONObject o = null;
            try { o = new JSONObject(sp.getString(rid, "{}")); } catch (Exception ignored) { }
            if (o != null && o.optBoolean("daily", false)) schedule(c, rid, o.optLong("at") + 86400000L, o.optString("title"), o.optString("text"), true);
            else sp.edit().remove(rid).apply();
        }
        show(c, rid == null ? 1 : rid.hashCode(), i.getStringExtra("title"), i.getStringExtra("text"));
    }
}
