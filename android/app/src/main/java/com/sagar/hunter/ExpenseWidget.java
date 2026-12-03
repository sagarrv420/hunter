package com.sagar.hunter;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Home-screen widget: today's and this month's spend (sent by the app after each change) and a + button. */
public class ExpenseWidget extends AppWidgetProvider {
    static final String PREFS = "hunter_widget";

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, views(c));
    }

    /** Called by the app with the latest totals. */
    static void save(Context c, String day, String month, String today, String monthTotal, boolean hide) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putString("day", day).putString("month", month).putString("today", today)
                .putString("monthTotal", monthTotal).putBoolean("hide", hide).apply();
        refresh(c);
    }

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, ExpenseWidget.class));
        for (int id : ids) m.updateAppWidget(id, views(c));
    }

    static RemoteViews views(Context c) {
        SharedPreferences sp = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        Date now = new Date();
        String nowDay = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now), nowMonth = nowDay.substring(0, 7);
        // nothing can be added without opening the app, so a new day / month starts at ₹0
        String today = nowDay.equals(sp.getString("day", "")) ? sp.getString("today", "₹0") : "₹0";
        String month = nowMonth.equals(sp.getString("month", "")) ? sp.getString("monthTotal", "₹0") : "₹0";
        boolean hide = sp.getBoolean("hide", false);

        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_expenses);
        v.setTextViewText(R.id.w_title, c.getPackageManager().getApplicationLabel(c.getApplicationInfo()) + " · today");
        v.setTextViewText(R.id.w_today, hide ? "₹ •••" : today);
        v.setTextViewText(R.id.w_month, hide ? "Tap to open" : "This month " + month);

        Intent add = new Intent(c, MainActivity.class).setAction(MainActivity.ACT_ADD).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Intent open = new Intent(c, MainActivity.class).setAction(MainActivity.ACT_OPEN).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.w_add, PendingIntent.getActivity(c, 11, add, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(c, 12, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return v;
    }
}
