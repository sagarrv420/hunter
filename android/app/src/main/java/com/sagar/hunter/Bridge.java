package com.sagar.hunter;

import android.Manifest;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.graphics.Color;
import android.view.View;
import android.view.Window;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.location.Address;
import android.location.Geocoder;
import android.location.Location;
import android.location.LocationManager;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.AlarmClock;
import android.provider.CalendarContract;
import android.provider.CallLog;
import android.provider.ContactsContract;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.telephony.SmsManager;
import android.util.Base64;
import android.app.AlertDialog;
import android.webkit.WebView;

import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * JavaScript bridge: window.HunterPhone.call(id, method, argsJson).
 * Every result is delivered back with window.__hpCb(id, {ok, data | error}).
 * Only HUNTER's own built-in pages (shipped in this APK) can use it. Phone data is returned to the page only;
 * the bridge itself never sends anything to the internet.
 */
public class Bridge implements WebViewCompat.WebMessageListener {
    private final Activity act;
    private final WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService bg = Executors.newSingleThreadExecutor();
    private volatile String pageUrl = "";
    private int nextReq = 100;
    private final Map<Integer, Runnable[]> pending = new HashMap<>();
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private SpeechRecognizer rec;
    private String recId = null;

    public Bridge(Activity act, WebView web) {
        this.act = act;
        this.web = web;
        tts = new TextToSpeech(act.getApplicationContext(), status -> ttsReady = (status == TextToSpeech.SUCCESS));
        ReminderReceiver.ensureChannel(act);
    }

    void setPageUrl(String url) { pageUrl = url == null ? "" : url; }

    /* Android only delivers messages from https://<HOST> (set in MainActivity), checked for every frame.
       We also require the main frame, so content embedded from elsewhere can never reach the phone. */
    private volatile JavaScriptReplyProxy proxy;

    @Override
    public void onPostMessage(WebView view, WebMessageCompat message, Uri sourceOrigin, boolean isMainFrame, JavaScriptReplyProxy replyProxy) {
        if (!isMainFrame || sourceOrigin == null || !"https".equals(sourceOrigin.getScheme())) return;
        String host = sourceOrigin.getHost();
        if (MainActivity.OLD_HOST.equals(host)) {
            // the old web address may only hand its saved data over, once, from the hand-over page
            if (!(act instanceof MainActivity) || !((MainActivity) act).migrating || !pageUrl.startsWith(MainActivity.MIGRATE_URL)) return;
            try {
                JSONObject m = new JSONObject(message.getData());
                if (!"migrate".equals(m.optString("method"))) return;
                JSONObject args = m.optJSONObject("args");
                JSONObject data = args == null ? null : args.optJSONObject("data");
                File f = new File(act.getFilesDir(), "migrate.json");
                if (data != null && data.length() > 0) try (FileOutputStream os = new FileOutputStream(f)) { os.write(data.toString().getBytes("UTF-8")); }
                JSONObject r = new JSONObject();
                r.put("id", "migrate"); r.put("ok", true);
                final JavaScriptReplyProxy rp = replyProxy;
                main.post(() -> { try { rp.postMessage(r.toString()); } catch (Exception ignored) { } });
                ((MainActivity) act).migrationDone(true);
            } catch (Exception e) {
                ((MainActivity) act).migrationDone(false);
            }
            return;
        }
        if (!MainActivity.HOST.equals(host)) return;
        proxy = replyProxy;
        try {
            JSONObject m = new JSONObject(message.getData());
            JSONObject args = m.optJSONObject("args");
            dispatch(m.optString("id"), m.optString("method"), args == null ? new JSONObject() : args);
        } catch (Exception ignored) { }
    }

    /** Native Android confirmation: web code cannot skip it. Runs ok only if the user taps the confirm button. */
    private void confirm(String id, String title, String msg, String yes, Runnable ok) {
        main.post(() -> {
            try {
                final boolean[] done = {false};
                new AlertDialog.Builder(act)
                        .setTitle(title)
                        .setMessage(msg)
                        .setPositiveButton(yes, (d, w) -> { done[0] = true; bg.execute(ok); })
                        .setNegativeButton("Cancel", (d, w) -> { done[0] = true; fail(id, "cancelled"); })
                        .setOnDismissListener(d -> { if (!done[0]) fail(id, "cancelled"); })
                        .show();
            } catch (Exception e) { fail(id, "cancelled"); }
        });
    }

    /* ---------------- reply helpers ---------------- */
    private void reply(String id, Object data) {
        try {
            JSONObject o = new JSONObject();
            o.put("ok", true);
            o.put("data", data == null ? JSONObject.NULL : data);
            send(id, o);
        } catch (Exception e) { fail(id, e.toString()); }
    }

    private void fail(String id, String err) {
        try {
            JSONObject o = new JSONObject();
            o.put("ok", false);
            o.put("error", err == null ? "error" : err);
            send(id, o);
        } catch (Exception ignored) { }
    }

    private void send(String id, JSONObject o) {
        try { o.put("id", id); } catch (Exception ignored) { }
        post(o.toString());
    }

    private void event(String type, String text) {
        try {
            JSONObject o = new JSONObject();
            o.put("evt", type);
            o.put("data", text == null ? "" : text);
            post(o.toString());
        } catch (Exception ignored) { }
    }

    private void post(String json) {
        main.post(() -> { JavaScriptReplyProxy p = proxy; if (p != null) try { p.postMessage(json); } catch (Exception ignored) { } });
    }

    /* ---------------- permissions ---------------- */
    private static String[] permsFor(String name) {
        switch (name) {
            case "contacts": return new String[]{Manifest.permission.READ_CONTACTS};
            case "call": return new String[]{Manifest.permission.CALL_PHONE};
            case "calllog": return new String[]{Manifest.permission.READ_CALL_LOG};
            case "sms": return new String[]{Manifest.permission.READ_SMS};
            case "smssend": return new String[]{Manifest.permission.SEND_SMS};
            case "calendar": return new String[]{Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR};
            case "location": return new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION};
            case "mic": return new String[]{Manifest.permission.RECORD_AUDIO};
            case "notify":
                return Build.VERSION.SDK_INT >= 33 ? new String[]{Manifest.permission.POST_NOTIFICATIONS} : new String[0];
            case "media":
                return Build.VERSION.SDK_INT >= 33
                        ? new String[]{Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO}
                        : new String[]{Manifest.permission.READ_EXTERNAL_STORAGE};
            default: return new String[0];
        }
    }

    private boolean has(String[] perms) {
        for (String p : perms) if (act.checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) return false;
        return true;
    }

    /** Runs ok on a background thread once all permissions in the groups are granted. */
    private void need(String id, String[] groups, Runnable ok) {
        List<String> missing = new ArrayList<>();
        for (String g : groups) for (String p : permsFor(g))
            if (act.checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) missing.add(p);
        if (missing.isEmpty()) { bg.execute(ok); return; }
        main.post(() -> {
            int code = nextReq++;
            pending.put(code, new Runnable[]{ok, () -> fail(id, "permission_denied")});
            act.requestPermissions(missing.toArray(new String[0]), code);
        });
    }

    void onPermissionResult(int code, int[] results) {
        Runnable[] r = pending.remove(code);
        if (r == null) return;
        boolean all = results.length > 0;
        for (int g : results) if (g != PackageManager.PERMISSION_GRANTED) all = false;
        if (all) bg.execute(r[0]); else r[1].run();
    }

    /* ---------------- entry point ---------------- */
    private void dispatch(String id, String method, JSONObject a) {
        try {
            switch (method) {
                case "status": reply(id, status()); break;
                case "perm": {
                    JSONArray g = a.optJSONArray("groups");
                    String[] groups = new String[g == null ? 0 : g.length()];
                    for (int i = 0; i < groups.length; i++) groups[i] = g.optString(i);
                    need(id, groups, () -> reply(id, status()));
                    break;
                }
                case "contacts": need(id, new String[]{"contacts"}, () -> reply(id, contacts(a.optString("q"), a.optInt("limit", 20)))); break;
                case "call": need(id, new String[]{"call"}, () -> confirm(id, "Call " + a.optString("name", a.optString("number")) + "?",
                        a.optString("number"), "Call", () -> main.post(() -> {
                    try {
                        act.startActivity(new Intent(Intent.ACTION_CALL, Uri.parse("tel:" + Uri.encode(a.optString("number")))));
                        reply(id, "calling");
                    } catch (Exception e) { fail(id, e.getMessage()); }
                }))); break;
                case "dial": main.post(() -> {
                    try { act.startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + Uri.encode(a.optString("number"))))); reply(id, "dialer"); }
                    catch (Exception e) { fail(id, e.getMessage()); }
                }); break;
                case "calllog": need(id, new String[]{"calllog"}, () -> reply(id, callLog(a.optInt("limit", 10), a.optString("type")))); break;
                case "sms": need(id, new String[]{"sms"}, () -> reply(id, sms(a.optInt("limit", 10), a.optString("q"), a.optLong("since", 0)))); break;
                case "smsSend": need(id, new String[]{"smssend"}, () -> confirm(id, "Send SMS to " + a.optString("name", a.optString("number")) + "?",
                        a.optString("number") + "\n\n" + a.optString("text"), "Send", () -> {
                    try {
                        SmsManager sm = Build.VERSION.SDK_INT >= 31 ? act.getSystemService(SmsManager.class) : SmsManager.getDefault();
                        ArrayList<String> parts = sm.divideMessage(a.optString("text"));
                        sm.sendMultipartTextMessage(a.optString("number"), null, parts, null, null);
                        reply(id, "sent");
                    } catch (Exception e) { fail(id, e.getMessage()); }
                })); break;
                case "alarm": main.post(() -> {
                    try {
                        Intent i = new Intent(AlarmClock.ACTION_SET_ALARM)
                                .putExtra(AlarmClock.EXTRA_HOUR, a.optInt("hour"))
                                .putExtra(AlarmClock.EXTRA_MINUTES, a.optInt("minute"))
                                .putExtra(AlarmClock.EXTRA_MESSAGE, a.optString("label", "HUNTER"))
                                .putExtra(AlarmClock.EXTRA_SKIP_UI, true)
                                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        act.startActivity(i);
                        reply(id, "alarm_set");
                    } catch (Exception e) { fail(id, e.getMessage()); }
                }); break;
                case "timer": main.post(() -> {
                    try {
                        Intent i = new Intent(AlarmClock.ACTION_SET_TIMER)
                                .putExtra(AlarmClock.EXTRA_LENGTH, a.optInt("seconds"))
                                .putExtra(AlarmClock.EXTRA_MESSAGE, a.optString("label", "HUNTER"))
                                .putExtra(AlarmClock.EXTRA_SKIP_UI, true)
                                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        act.startActivity(i);
                        reply(id, "timer_set");
                    } catch (Exception e) { fail(id, e.getMessage()); }
                }); break;
                case "calAdd": need(id, new String[]{"calendar"}, () -> confirm(id, "Add to calendar?",
                        a.optString("title", "Event") + "\n" + java.text.DateFormat.getDateTimeInstance().format(new java.util.Date(a.optLong("start"))), "Add",
                        () -> reply(id, calAdd(a)))); break;
                case "calList": need(id, new String[]{"calendar"}, () -> reply(id, calList(a.optLong("from"), a.optLong("to")))); break;
                case "remind": need(id, new String[]{"notify"}, () -> {
                    ReminderReceiver.schedule(act, a.optString("rid"), a.optLong("at"), a.optString("title", "HUNTER reminder"), a.optString("text"));
                    reply(id, "scheduled");
                }); break;
                case "remindDaily": need(id, new String[]{"notify"}, () -> {
                    boolean exact = ReminderReceiver.schedule(act, a.optString("rid"), a.optLong("at"), a.optString("title", "HUNTER"), a.optString("text"), true);
                    reply(id, exact ? "exact" : "approximate");
                }); break;
                case "keyWrap": bg.execute(() -> {
                    try { reply(id, keyCrypt(true, a.optString("data"))); } catch (Exception e) { fail(id, "keystore: " + e.getMessage()); }
                }); break;
                case "keyUnwrap": bg.execute(() -> {
                    try { reply(id, keyCrypt(false, a.optString("data"))); } catch (Exception e) { fail(id, "keystore: " + e.getMessage()); }
                }); break;
                case "ocr": bg.execute(() -> {
                    try { reply(id, ocr(a.optString("data"))); } catch (Exception e) { fail(id, "ocr: " + e.getMessage()); }
                }); break;
                case "widgetUpdate": ExpenseWidget.save(act, a.optString("day"), a.optString("month"), a.optString("today", "₹0"),
                        a.optString("monthTotal", "₹0"), a.optBoolean("hide", false)); reply(id, "ok"); break;
                case "updatePrepare": bg.execute(() -> {
                    try {
                        long b = Updater.prepare(act, a.optString("url"), pct -> event("updProgress", String.valueOf(pct)));
                        reply(id, updState(b));
                    } catch (Exception e) { fail(id, e.getMessage()); }
                }); break;
                case "updateAuto": act.getSharedPreferences("hunter_update", Activity.MODE_PRIVATE).edit().putBoolean("auto", a.optBoolean("on", true)).apply(); reply(id, "ok"); break;
                case "updateStatus": reply(id, updState(Updater.readyBuild(act))); break;
                case "updateInstall": main.post(() -> {
                    if (!Updater.canInstall(act)) {
                        try { act.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.getPackageName()))); } catch (Exception ignored) { }
                        fail(id, "allow_installs"); return;
                    }
                    bg.execute(() -> { try { Updater.install(act); reply(id, "installing"); } catch (Exception e) { fail(id, e.getMessage()); } });
                }); break;
                case "takeAction": { JSONObject p = pendingAction; pendingAction = null; reply(id, p); break; }
                case "remindCancel": ReminderReceiver.cancel(act, a.optString("rid")); reply(id, "cancelled"); break;
                case "notify": need(id, new String[]{"notify"}, () -> {
                    ReminderReceiver.show(act, (int) (System.currentTimeMillis() % 100000), a.optString("title", "HUNTER"), a.optString("text"));
                    reply(id, "shown");
                }); break;
                case "notifs": {
                    if (!NotifListener.enabled(act)) { fail(id, "notif_access"); break; }
                    reply(id, NotifListener.recent(a.optInt("limit", 15)));
                    break;
                }
                case "notifAccess": main.post(() -> {
                    try { act.startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)); reply(id, "opened"); }
                    catch (Exception e) { fail(id, e.getMessage()); }
                }); break;
                case "torch": bg.execute(() -> {
                    try {
                        CameraManager cm = (CameraManager) act.getSystemService(Activity.CAMERA_SERVICE);
                        boolean done = false;
                        for (String cid : cm.getCameraIdList()) {
                            Boolean f = cm.getCameraCharacteristics(cid).get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                            if (f != null && f) { cm.setTorchMode(cid, a.optBoolean("on", true)); done = true; break; }
                        }
                        if (done) reply(id, a.optBoolean("on", true) ? "on" : "off"); else fail(id, "no_flash");
                    } catch (Exception e) { fail(id, e.getMessage()); }
                }); break;
                case "battery": reply(id, battery()); break;
                case "location": need(id, new String[]{"location"}, () -> location(id)); break;
                case "apps": bg.execute(() -> reply(id, apps())); break;
                case "openApp": bg.execute(() -> openApp(id, a.optString("name"))); break;
                case "apps": bg.execute(() -> { try { reply(id, apps()); } catch (Exception e) { fail(id, e.getMessage()); } }); break;
                case "appIcon": bg.execute(() -> { try { reply(id, appIcon(a.optString("pkg"), Math.min(192, Math.max(48, a.optInt("size", 96))))); } catch (Exception e) { fail(id, e.getMessage()); } }); break;
                case "launch": bg.execute(() -> {
                    try {
                        String pkg = a.optString("pkg");
                        if (!PKG.matcher(pkg).matches()) { fail(id, "bad_pkg"); return; }
                        final Intent li = act.getPackageManager().getLaunchIntentForPackage(pkg);
                        if (li == null) { fail(id, "app_not_found"); return; }
                        main.post(() -> { try { act.startActivity(li.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); reply(id, "opened"); } catch (Exception e) { fail(id, e.getMessage()); } });
                    } catch (Exception e) { fail(id, e.getMessage()); }
                }); break;
                case "openUrl": main.post(() -> {
                    try {
                        Uri u = Uri.parse(a.optString("url"));
                        if (!"https".equals(u.getScheme()) && !"http".equals(u.getScheme())) { fail(id, "not_allowed"); return; }
                        act.startActivity(new Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); reply(id, "opened");
                    }
                    catch (Exception e) { fail(id, e.getMessage()); }
                }); break;
                case "listen": need(id, new String[]{"mic"}, () -> main.post(() -> listen(id, a.optString("lang", "en-IN")))); break;
                case "listenStop": main.post(() -> { if (rec != null) rec.stopListening(); reply(id, "stopped"); }); break;
                case "listenCancel": main.post(() -> { if (rec != null) rec.cancel(); if (recId != null) fail(recId, "aborted"); recId = null; reply(id, "cancelled"); }); break;
                case "speak": speak(id, a.optString("text"), a.optString("lang", "en-IN"), (float) a.optDouble("rate", 1.0)); break;
                case "stopSpeak": if (tts != null) tts.stop(); reply(id, "stopped"); break;
                case "save": bg.execute(() -> { try { reply(id, save(a).toString()); } catch (Exception e) { fail(id, e.getMessage()); } }); break;
                case "share": bg.execute(() -> share(id, a)); break;
                case "files": need(id, new String[]{"media"}, () -> reply(id, files(a.optString("q"), a.optInt("limit", 20)))); break;
                case "photos": need(id, new String[]{"media"}, () -> {
                    try { reply(id, photos(a.optInt("offset", 0), Math.min(60, a.optInt("limit", 30)), a.optString("album"))); }
                    catch (Exception e) { fail(id, e.getMessage()); }
                }); break;
                case "photo": need(id, new String[]{"media"}, () -> {
                    try { reply(id, photo(a.optString("uri"), Math.min(4096, a.optInt("max", 2048)))); }
                    catch (Exception e) { fail(id, e.getMessage()); }
                }); break;
                case "shareUri": main.post(() -> {
                    try {
                        Uri u = Uri.parse(a.optString("uri"));
                        if (!"content".equals(u.getScheme()) || !"media".equals(u.getAuthority())) { fail(id, "not_allowed"); return; }
                        Intent send = new Intent(Intent.ACTION_SEND).setType(a.optString("mime", "image/*"))
                                .putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        act.startActivity(Intent.createChooser(send, "Share via"));
                        reply(id, "shared");
                    } catch (Exception e) { fail(id, e.getMessage()); }
                }); break;
                case "openFile": main.post(() -> {
                    try {
                        Uri fu = Uri.parse(a.optString("uri"));
                        if (!"content".equals(fu.getScheme()) || act.getPackageName().equals(fu.getAuthority())) { fail(id, "not_allowed"); return; }
                        Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(fu, a.optString("mime", "*/*"))
                                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                        act.startActivity(i);
                        reply(id, "opened");
                    } catch (Exception e) { fail(id, e.getMessage()); }
                }); break;
                case "bars": main.post(() -> {
                    try {
                        int c = Color.parseColor(a.optString("color", "#F3F4EE"));
                        Window w = act.getWindow();
                        w.setStatusBarColor(c);
                        w.setNavigationBarColor(c);
                        View d = w.getDecorView();
                        int f = d.getSystemUiVisibility();
                        int lightFlags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                        if (a.optBoolean("light", true)) f |= lightFlags; else f &= ~lightFlags;
                        d.setSystemUiVisibility(f);
                        reply(id, "ok");
                    } catch (Exception e) { fail(id, e.getMessage()); }
                }); break;
                case "device": {
                    JSONObject d = new JSONObject();
                    d.put("model", Build.MANUFACTURER + " " + Build.MODEL);
                    d.put("android", Build.VERSION.RELEASE);
                    d.put("sdk", Build.VERSION.SDK_INT);
                    d.put("app", act.getPackageManager().getPackageInfo(act.getPackageName(), 0).versionName);
                    reply(id, d);
                    break;
                }
                case "migrateTake": bg.execute(() -> {
                    try {
                        File f = new File(act.getFilesDir(), "migrate.json");
                        if (!f.exists()) { reply(id, null); return; }
                        byte[] b = java.nio.file.Files.readAllBytes(f.toPath());
                        reply(id, new JSONObject(new String(b, "UTF-8")));
                    } catch (Exception e) { reply(id, null); }
                }); break;
                case "migrateDone": new File(act.getFilesDir(), "migrate.json").delete(); reply(id, "ok"); break;
                default: fail(id, "unknown_method " + method);
            }
        } catch (Exception e) {
            fail(id, e.toString());
        }
    }

    /* ---------------- implementations ---------------- */
    private JSONObject status() {
        JSONObject s = new JSONObject();
        try {
            for (String g : new String[]{"contacts", "call", "calllog", "sms", "smssend", "calendar", "location", "mic", "notify", "media"})
                s.put(g, has(permsFor(g)));
            s.put("notifAccess", NotifListener.enabled(act));
            s.put("sdk", Build.VERSION.SDK_INT);
            s.put("pkg", act.getPackageName());
            android.content.pm.PackageInfo pi = act.getPackageManager().getPackageInfo(act.getPackageName(), 0);
            s.put("versionCode", Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
            s.put("versionName", pi.versionName);
        } catch (Exception ignored) { }
        return s;
    }

    private JSONArray contacts(String q, int limit) {
        JSONArray out = new JSONArray();
        ContentResolver cr = act.getContentResolver();
        String sel = q == null || q.isEmpty() ? null : ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " LIKE ?";
        String[] args = sel == null ? null : new String[]{"%" + q + "%"};
        try (Cursor c = cr.query(ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                new String[]{ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER},
                sel, args, ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " ASC")) {
            if (c != null) {
                java.util.HashSet<String> seen = new java.util.HashSet<>();
                while (c.moveToNext() && out.length() < limit) {
                    String name = c.getString(0), num = c.getString(1);
                    String key = name + "|" + (num == null ? "" : num.replaceAll("[^0-9+]", ""));
                    if (seen.add(key)) {
                        JSONObject o = new JSONObject();
                        o.put("name", name);
                        o.put("number", num);
                        out.put(o);
                    }
                }
            }
        } catch (Exception ignored) { }
        return out;
    }

    private JSONArray callLog(int limit, String type) {
        JSONArray out = new JSONArray();
        String sel = "missed".equals(type) ? CallLog.Calls.TYPE + "=" + CallLog.Calls.MISSED_TYPE : null;
        try (Cursor c = act.getContentResolver().query(CallLog.Calls.CONTENT_URI,
                new String[]{CallLog.Calls.NUMBER, CallLog.Calls.CACHED_NAME, CallLog.Calls.TYPE, CallLog.Calls.DATE, CallLog.Calls.DURATION},
                sel, null, CallLog.Calls.DATE + " DESC")) {
            if (c != null) while (c.moveToNext() && out.length() < limit) {
                JSONObject o = new JSONObject();
                o.put("number", c.getString(0));
                o.put("name", c.getString(1));
                int t = c.getInt(2);
                o.put("type", t == CallLog.Calls.INCOMING_TYPE ? "incoming" : t == CallLog.Calls.OUTGOING_TYPE ? "outgoing" : t == CallLog.Calls.MISSED_TYPE ? "missed" : "other");
                o.put("date", c.getLong(3));
                o.put("duration", c.getLong(4));
                out.put(o);
            }
        } catch (Exception ignored) { }
        return out;
    }

    private JSONArray sms(int limit, String q, long since) {
        JSONArray out = new JSONArray();
        List<String> conds = new ArrayList<>();
        List<String> args = new ArrayList<>();
        if (q != null && !q.isEmpty()) { conds.add("body LIKE ?"); args.add("%" + q + "%"); }
        if (since > 0) { conds.add("date >= ?"); args.add(String.valueOf(since)); }
        String sel = conds.isEmpty() ? null : String.join(" AND ", conds);
        try (Cursor c = act.getContentResolver().query(Uri.parse("content://sms/inbox"),
                new String[]{"address", "body", "date", "read"}, sel, args.isEmpty() ? null : args.toArray(new String[0]), "date DESC")) {
            if (c != null) while (c.moveToNext() && out.length() < limit) {
                JSONObject o = new JSONObject();
                o.put("from", c.getString(0));
                o.put("body", c.getString(1));
                o.put("date", c.getLong(2));
                o.put("read", c.getInt(3) == 1);
                out.put(o);
            }
        } catch (Exception ignored) { }
        return out;
    }

    private Object calAdd(JSONObject a) {
        try {
            long calId = -1;
            try (Cursor c = act.getContentResolver().query(CalendarContract.Calendars.CONTENT_URI,
                    new String[]{CalendarContract.Calendars._ID, CalendarContract.Calendars.IS_PRIMARY},
                    CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL + ">=" + CalendarContract.Calendars.CAL_ACCESS_CONTRIBUTOR + " AND " + CalendarContract.Calendars.VISIBLE + "=1",
                    null, null)) {
                if (c != null) while (c.moveToNext()) {
                    if (calId == -1) calId = c.getLong(0);
                    if (c.getInt(1) == 1) { calId = c.getLong(0); break; }
                }
            }
            if (calId == -1) return "no_calendar";
            long start = a.optLong("start");
            long end = a.optLong("end", start + 60L * 60 * 1000);
            ContentValues v = new ContentValues();
            v.put(CalendarContract.Events.CALENDAR_ID, calId);
            v.put(CalendarContract.Events.TITLE, a.optString("title", "Event"));
            v.put(CalendarContract.Events.DESCRIPTION, a.optString("desc", "Added by HUNTER"));
            v.put(CalendarContract.Events.DTSTART, start);
            v.put(CalendarContract.Events.DTEND, end);
            v.put(CalendarContract.Events.EVENT_TIMEZONE, TimeZone.getDefault().getID());
            Uri u = act.getContentResolver().insert(CalendarContract.Events.CONTENT_URI, v);
            if (u != null) {
                ContentValues r = new ContentValues();
                r.put(CalendarContract.Reminders.EVENT_ID, ContentUris.parseId(u));
                r.put(CalendarContract.Reminders.MINUTES, a.optInt("remindMin", 15));
                r.put(CalendarContract.Reminders.METHOD, CalendarContract.Reminders.METHOD_ALERT);
                act.getContentResolver().insert(CalendarContract.Reminders.CONTENT_URI, r);
                return "added";
            }
            return "failed";
        } catch (Exception e) { return "error: " + e.getMessage(); }
    }

    private JSONArray calList(long from, long to) {
        JSONArray out = new JSONArray();
        if (from <= 0) from = System.currentTimeMillis();
        if (to <= from) to = from + 24L * 60 * 60 * 1000;
        Uri.Builder b = CalendarContract.Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(b, from);
        ContentUris.appendId(b, to);
        try (Cursor c = act.getContentResolver().query(b.build(),
                new String[]{CalendarContract.Instances.TITLE, CalendarContract.Instances.BEGIN, CalendarContract.Instances.END, CalendarContract.Instances.ALL_DAY, CalendarContract.Instances.EVENT_LOCATION},
                null, null, CalendarContract.Instances.BEGIN + " ASC")) {
            if (c != null) while (c.moveToNext() && out.length() < 50) {
                JSONObject o = new JSONObject();
                o.put("title", c.getString(0));
                o.put("begin", c.getLong(1));
                o.put("end", c.getLong(2));
                o.put("allDay", c.getInt(3) == 1);
                o.put("where", c.getString(4));
                out.put(o);
            }
        } catch (Exception ignored) { }
        return out;
    }

    private JSONObject battery() {
        JSONObject o = new JSONObject();
        try {
            Intent b = act.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            int level = b == null ? -1 : b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
            int scale = b == null ? 100 : b.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
            int st = b == null ? -1 : b.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
            int temp = b == null ? 0 : b.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0);
            o.put("percent", level < 0 ? -1 : Math.round(level * 100f / scale));
            o.put("charging", st == BatteryManager.BATTERY_STATUS_CHARGING || st == BatteryManager.BATTERY_STATUS_FULL);
            o.put("tempC", temp / 10.0);
        } catch (Exception ignored) { }
        return o;
    }

    @SuppressWarnings("deprecation")
    private void location(String id) {
        try {
            LocationManager lm = (LocationManager) act.getSystemService(Activity.LOCATION_SERVICE);
            Location best = null;
            for (String p : lm.getProviders(true)) {
                Location l = lm.getLastKnownLocation(p);
                if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
            }
            if (best == null || System.currentTimeMillis() - best.getTime() > 10 * 60 * 1000) {
                if (Build.VERSION.SDK_INT >= 30) {
                    String prov = lm.isProviderEnabled(LocationManager.GPS_PROVIDER) ? LocationManager.GPS_PROVIDER : LocationManager.NETWORK_PROVIDER;
                    final Location fallback = best;
                    lm.getCurrentLocation(prov, null, bg, l -> sendLocation(id, l != null ? l : fallback));
                    return;
                }
            }
            sendLocation(id, best);
        } catch (Exception e) { fail(id, e.getMessage()); }
    }

    @SuppressWarnings("deprecation")
    private void sendLocation(String id, Location l) {
        if (l == null) { fail(id, "no_location (turn on Location)"); return; }
        try {
            JSONObject o = new JSONObject();
            o.put("lat", l.getLatitude());
            o.put("lon", l.getLongitude());
            o.put("accuracy", l.getAccuracy());
            try {
                if (Geocoder.isPresent()) {
                    List<Address> ad = new Geocoder(act, Locale.getDefault()).getFromLocation(l.getLatitude(), l.getLongitude(), 1);
                    if (ad != null && !ad.isEmpty()) o.put("address", ad.get(0).getAddressLine(0));
                }
            } catch (Exception ignored) { }
            reply(id, o);
        } catch (Exception e) { fail(id, e.getMessage()); }
    }

    private JSONArray apps() {
        JSONArray out = new JSONArray();
        PackageManager pm = act.getPackageManager();
        Intent i = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        for (ResolveInfo r : pm.queryIntentActivities(i, 0)) {
            try {
                JSONObject o = new JSONObject();
                o.put("label", r.loadLabel(pm).toString());
                o.put("pkg", r.activityInfo.packageName);
                out.put(o);
            } catch (Exception ignored) { }
        }
        return out;
    }

    private static final java.util.regex.Pattern PKG = java.util.regex.Pattern.compile("^[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z0-9_]+)+$");

    /** Apps that appear in the phone's app drawer: name + package only. */
    private org.json.JSONArray apps() throws Exception {
        PackageManager pm = act.getPackageManager();
        Intent i = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        java.util.TreeMap<String, String> seen = new java.util.TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        java.util.HashSet<String> pkgs = new java.util.HashSet<>();
        for (ResolveInfo r : pm.queryIntentActivities(i, 0)) {
            String pkg = r.activityInfo.packageName;
            if (pkg.equals(act.getPackageName()) || !pkgs.add(pkg)) continue;
            String label = r.loadLabel(pm).toString();
            String key = label + "\u0000" + pkg;
            seen.put(key, pkg);
        }
        org.json.JSONArray out = new org.json.JSONArray();
        for (java.util.Map.Entry<String, String> e : seen.entrySet()) {
            JSONObject o = new JSONObject();
            o.put("pkg", e.getValue()); o.put("label", e.getKey().substring(0, e.getKey().indexOf('\u0000')));
            out.put(o);
        }
        return out;
    }

    /** The app's own launcher icon, as a small PNG. */
    private String appIcon(String pkg, int size) throws Exception {
        if (!PKG.matcher(pkg).matches()) throw new Exception("bad_pkg");
        android.graphics.drawable.Drawable d = act.getPackageManager().getApplicationIcon(pkg);
        android.graphics.Bitmap b = android.graphics.Bitmap.createBitmap(size, size, android.graphics.Bitmap.Config.ARGB_8888);
        android.graphics.Canvas c = new android.graphics.Canvas(b);
        d.setBounds(0, 0, size, size); d.draw(c);
        java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
        b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, bo); b.recycle();
        return "data:image/png;base64," + Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP);
    }

    private void openApp(String id, String name) {
        try {
            PackageManager pm = act.getPackageManager();
            String want = name.toLowerCase(Locale.ROOT).trim();
            String bestPkg = null; int bestScore = 0;
            Intent i = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
            for (ResolveInfo r : pm.queryIntentActivities(i, 0)) {
                String label = r.loadLabel(pm).toString().toLowerCase(Locale.ROOT);
                String pkg = r.activityInfo.packageName.toLowerCase(Locale.ROOT);
                int score = label.equals(want) ? 3 : label.startsWith(want) ? 2 : (label.contains(want) || pkg.contains(want.replace(" ", ""))) ? 1 : 0;
                if (score > bestScore) { bestScore = score; bestPkg = r.activityInfo.packageName; }
            }
            if (bestPkg == null) { fail(id, "app_not_found"); return; }
            final Intent launch = pm.getLaunchIntentForPackage(bestPkg);
            final String label = pm.getApplicationLabel(pm.getApplicationInfo(bestPkg, 0)).toString();
            main.post(() -> {
                try { act.startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); reply(id, label); }
                catch (Exception e) { fail(id, e.getMessage()); }
            });
        } catch (Exception e) { fail(id, e.getMessage()); }
    }

    private void listen(String id, String lang) {
        try {
            if (!SpeechRecognizer.isRecognitionAvailable(act)) { fail(id, "no_recognizer"); return; }
            if (rec != null) { rec.destroy(); rec = null; }
            if (recId != null) fail(recId, "aborted");
            recId = id;
            rec = SpeechRecognizer.createSpeechRecognizer(act);
            rec.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle params) { event("listen", "ready"); }
                @Override public void onBeginningOfSpeech() { }
                @Override public void onRmsChanged(float rmsdB) { }
                @Override public void onBufferReceived(byte[] buffer) { }
                @Override public void onEndOfSpeech() { }
                @Override public void onError(int error) {
                    String e = error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ? "no-speech"
                            : error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "not-allowed" : "error-" + error;
                    if (recId != null) fail(recId, e);
                    recId = null;
                }
                @Override public void onResults(Bundle results) {
                    ArrayList<String> r = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if (recId != null) reply(recId, r != null && !r.isEmpty() ? r.get(0) : "");
                    recId = null;
                }
                @Override public void onPartialResults(Bundle partial) {
                    ArrayList<String> r = partial.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if (r != null && !r.isEmpty()) event("partial", r.get(0));
                }
                @Override public void onEvent(int eventType, Bundle params) { }
            });
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
                    .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                    .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            rec.startListening(i);
        } catch (Exception e) { fail(id, e.getMessage()); recId = null; }
    }

    private void speak(String id, String text, String lang, float rate) {
        if (tts == null || !ttsReady) { fail(id, "tts_not_ready"); return; }
        try {
            Locale loc = Locale.forLanguageTag(lang);
            int r = tts.isLanguageAvailable(loc);
            tts.setLanguage(r >= TextToSpeech.LANG_AVAILABLE ? loc : new Locale("en", "IN"));
            tts.setSpeechRate(rate <= 0 ? 1f : rate);
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String u) { }
                @Override public void onDone(String u) { reply(u, "done"); }
                @Override public void onError(String u) { fail(u, "tts_error"); }
            });
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id);
        } catch (Exception e) { fail(id, e.getMessage()); }
    }

    /** Saves base64 data to Downloads/HUNTER (or Pictures/HUNTER for images). Returns the content URI. */
    private Uri save(JSONObject a) throws Exception {
        String name = a.optString("name", "hunter-file").replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").replace("..", "_");
        if (name.isEmpty() || name.startsWith(".")) name = "hunter-file" + name;
        String mime = a.optString("mime", "application/octet-stream");
        byte[] bytes = Base64.decode(a.optString("b64"), Base64.DEFAULT);
        if (Build.VERSION.SDK_INT >= 29) {
            boolean img = mime.startsWith("image/");
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, (img ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS) + "/HUNTER");
            Uri col = img ? MediaStore.Images.Media.EXTERNAL_CONTENT_URI : MediaStore.Downloads.EXTERNAL_CONTENT_URI;
            Uri u = act.getContentResolver().insert(col, v);
            if (u == null) throw new Exception("save_failed");
            try (OutputStream os = act.getContentResolver().openOutputStream(u)) {
                if (os == null) throw new Exception("save_failed");
                os.write(bytes);
            }
            return u;
        } else {
            File dir = new File(act.getExternalFilesDir(null), "HUNTER");
            if (!dir.exists() && !dir.mkdirs()) throw new Exception("save_failed");
            File f = new File(dir, name);
            try (FileOutputStream os = new FileOutputStream(f)) { os.write(bytes); }
            return Uri.fromFile(f);
        }
    }

    private void share(String id, JSONObject a) {
        try {
            final Intent send = new Intent(Intent.ACTION_SEND);
            if (a.has("b64")) {
                Uri u = save(a);
                send.setType(a.optString("mime", "*/*"));
                send.putExtra(Intent.EXTRA_STREAM, u);
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } else {
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_TEXT, a.optString("text"));
            }
            main.post(() -> {
                try { act.startActivity(Intent.createChooser(send, "Share via")); reply(id, "shared"); }
                catch (Exception e) { fail(id, e.getMessage()); }
            });
        } catch (Exception e) { fail(id, e.getMessage()); }
    }

    private JSONArray files(String q, int limit) {
        JSONArray out = new JSONArray();
        Uri col = MediaStore.Files.getContentUri("external");
        String sel = q == null || q.isEmpty() ? null : MediaStore.MediaColumns.DISPLAY_NAME + " LIKE ?";
        String[] args = sel == null ? null : new String[]{"%" + q + "%"};
        try (Cursor c = act.getContentResolver().query(col,
                new String[]{MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.SIZE, MediaStore.MediaColumns.DATE_MODIFIED, MediaStore.MediaColumns.MIME_TYPE},
                sel, args, MediaStore.MediaColumns.DATE_MODIFIED + " DESC")) {
            if (c != null) while (c.moveToNext() && out.length() < limit) {
                JSONObject o = new JSONObject();
                o.put("name", c.getString(1));
                o.put("size", c.getLong(2));
                o.put("date", c.getLong(3) * 1000);
                o.put("mime", c.getString(4));
                o.put("uri", ContentUris.withAppendedId(col, c.getLong(0)).toString());
                out.put(o);
            }
        } catch (Exception ignored) { }
        return out;
    }

    /* ---------------- photos (stay on the phone: thumbnails go to the screen only) ---------------- */
    private JSONObject photos(int offset, int limit, String album) throws Exception {
        android.content.ContentResolver cr = act.getContentResolver();
        Uri col = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
        String sel = album == null || album.isEmpty() ? null : MediaStore.Images.Media.BUCKET_DISPLAY_NAME + " = ?";
        String[] args = sel == null ? null : new String[]{album};
        JSONArray items = new JSONArray();
        int total = 0;
        try (Cursor c = cr.query(col, new String[]{MediaStore.Images.Media._ID, MediaStore.Images.Media.DISPLAY_NAME,
                        MediaStore.Images.Media.DATE_MODIFIED, MediaStore.Images.Media.BUCKET_DISPLAY_NAME, MediaStore.Images.Media.MIME_TYPE},
                sel, args, MediaStore.Images.Media.DATE_MODIFIED + " DESC")) {
            if (c != null) {
                total = c.getCount();
                if (offset < total && c.moveToPosition(offset)) do {
                    long pid = c.getLong(0);
                    Uri u = ContentUris.withAppendedId(col, pid);
                    JSONObject o = new JSONObject();
                    o.put("uri", u.toString());
                    o.put("name", c.getString(1));
                    o.put("date", c.getLong(2) * 1000);
                    o.put("album", c.getString(3));
                    o.put("mime", c.getString(4));
                    o.put("thumb", thumb(cr, u, pid));
                    items.put(o);
                } while (items.length() < limit && c.moveToNext());
            }
        }
        JSONObject out = new JSONObject();
        out.put("items", items);
        out.put("total", total);
        if (offset == 0 && (album == null || album.isEmpty())) {
            Map<String, Integer> counts = new HashMap<>();
            try (Cursor c = cr.query(col, new String[]{MediaStore.Images.Media.BUCKET_DISPLAY_NAME}, null, null, null)) {
                if (c != null) while (c.moveToNext()) { String b = c.getString(0); if (b != null) counts.put(b, counts.getOrDefault(b, 0) + 1); }
            }
            List<Map.Entry<String, Integer>> e = new ArrayList<>(counts.entrySet());
            e.sort((x, y) -> y.getValue() - x.getValue());
            JSONArray albums = new JSONArray();
            for (int i = 0; i < e.size() && i < 12; i++) { JSONObject b = new JSONObject(); b.put("name", e.get(i).getKey()); b.put("count", e.get(i).getValue()); albums.put(b); }
            out.put("albums", albums);
        }
        return out;
    }

    private String thumb(android.content.ContentResolver cr, Uri u, long pid) {
        try {
            android.graphics.Bitmap b;
            if (Build.VERSION.SDK_INT >= 29) b = cr.loadThumbnail(u, new android.util.Size(256, 256), null);
            else b = MediaStore.Images.Thumbnails.getThumbnail(cr, pid, MediaStore.Images.Thumbnails.MINI_KIND, null);
            if (b == null) return "";
            java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
            b.compress(android.graphics.Bitmap.CompressFormat.JPEG, 72, bo);
            return "data:image/jpeg;base64," + Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) { return ""; }
    }

    /** One photo, resized to fit max px, upright, as JPEG base64: for Image Studio. */
    private JSONObject photo(String uri, int max) throws Exception {
        Uri u = Uri.parse(uri);
        if (!"content".equals(u.getScheme()) || !"media".equals(u.getAuthority())) throw new Exception("not_allowed");
        android.graphics.Bitmap bmp;
        if (Build.VERSION.SDK_INT >= 28) {
            android.graphics.ImageDecoder.Source src = android.graphics.ImageDecoder.createSource(act.getContentResolver(), u);
            bmp = android.graphics.ImageDecoder.decodeBitmap(src, (dec, info, s2) -> {
                int w = info.getSize().getWidth(), h = info.getSize().getHeight();
                float k = Math.min(1f, (float) max / Math.max(w, h));
                dec.setTargetSize(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
                dec.setAllocator(android.graphics.ImageDecoder.ALLOCATOR_SOFTWARE);
            });
        } else {
            android.graphics.BitmapFactory.Options op = new android.graphics.BitmapFactory.Options();
            op.inJustDecodeBounds = true;
            try (java.io.InputStream in = act.getContentResolver().openInputStream(u)) { android.graphics.BitmapFactory.decodeStream(in, null, op); }
            int ss = 1; while (Math.max(op.outWidth, op.outHeight) / (ss * 2) >= max) ss *= 2;
            op = new android.graphics.BitmapFactory.Options(); op.inSampleSize = ss;
            try (java.io.InputStream in = act.getContentResolver().openInputStream(u)) { bmp = android.graphics.BitmapFactory.decodeStream(in, null, op); }
        }
        if (bmp == null) throw new Exception("cannot_read_photo");
        java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
        bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG, 92, bo);
        JSONObject o = new JSONObject();
        o.put("b64", Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP));
        o.put("w", bmp.getWidth()); o.put("h", bmp.getHeight());
        return o;
    }

    private JSONObject updState(long build) {
        JSONObject o = new JSONObject();
        try { o.put("ready", build); o.put("canInstall", Updater.canInstall(act)); o.put("silent", Updater.silent(act)); } catch (Exception ignored) { }
        return o;
    }

    /* ---------------- things other apps / the widget hand to HUNTER (always treated as untrusted data) ---------------- */
    volatile JSONObject pendingAction = null;
    void setAction(JSONObject a) { pendingAction = a; event("action", a.optString("type")); }

    /* ---------------- receipt text recognition: ML Kit, on the phone, offline ---------------- */
    private JSONObject ocr(String b64) throws Exception {
        byte[] bytes = Base64.decode(b64, Base64.NO_WRAP);
        if (bytes.length > 20 * 1024 * 1024) throw new Exception("image too large");
        android.graphics.Bitmap bmp = android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        if (bmp == null) throw new Exception("not an image");
        com.google.mlkit.vision.text.TextRecognizer rec = com.google.mlkit.vision.text.TextRecognition.getClient(
                com.google.mlkit.vision.text.latin.TextRecognizerOptions.DEFAULT_OPTIONS);
        try {
            com.google.mlkit.vision.text.Text t = com.google.android.gms.tasks.Tasks.await(
                    rec.process(com.google.mlkit.vision.common.InputImage.fromBitmap(bmp, 0)), 30, java.util.concurrent.TimeUnit.SECONDS);
            JSONArray lines = new JSONArray();
            for (com.google.mlkit.vision.text.Text.TextBlock b : t.getTextBlocks())
                for (com.google.mlkit.vision.text.Text.Line l : b.getLines()) {
                    JSONObject o = new JSONObject();
                    o.put("text", l.getText());
                    android.graphics.Rect r = l.getBoundingBox();
                    if (r != null) { o.put("y", r.top); o.put("h", r.height()); }
                    lines.put(o);
                }
            JSONObject out = new JSONObject();
            out.put("text", t.getText()); out.put("lines", lines);
            return out;
        } finally { rec.close(); }
    }

    /* ---------------- Android Keystore: protects secrets HUNTER keeps on the phone (sync key) ---------------- */
    private static final String KS_ALIAS = "hunter_secrets";
    private javax.crypto.SecretKey ksKey() throws Exception {
        java.security.KeyStore ks = java.security.KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (!ks.containsAlias(KS_ALIAS)) {
            javax.crypto.KeyGenerator kg = javax.crypto.KeyGenerator.getInstance(android.security.keystore.KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            kg.init(new android.security.keystore.KeyGenParameterSpec.Builder(KS_ALIAS,
                    android.security.keystore.KeyProperties.PURPOSE_ENCRYPT | android.security.keystore.KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(android.security.keystore.KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(android.security.keystore.KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256).build());
            kg.generateKey();
        }
        return (javax.crypto.SecretKey) ks.getKey(KS_ALIAS, null);
    }
    /** wrap: base64 plain -> base64(iv|ciphertext); unwrap: the reverse. The key never leaves the Keystore. */
    private String keyCrypt(boolean wrap, String data) throws Exception {
        javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
        if (wrap) {
            c.init(javax.crypto.Cipher.ENCRYPT_MODE, ksKey());
            byte[] iv = c.getIV(), ct = c.doFinal(Base64.decode(data, Base64.NO_WRAP));
            byte[] out = new byte[iv.length + ct.length];
            System.arraycopy(iv, 0, out, 0, iv.length); System.arraycopy(ct, 0, out, iv.length, ct.length);
            return Base64.encodeToString(out, Base64.NO_WRAP);
        }
        byte[] in = Base64.decode(data, Base64.NO_WRAP);
        c.init(javax.crypto.Cipher.DECRYPT_MODE, ksKey(), new javax.crypto.spec.GCMParameterSpec(128, in, 0, 12));
        return Base64.encodeToString(c.doFinal(in, 12, in.length - 12), Base64.NO_WRAP);
    }

    void destroy() {
        try { if (tts != null) tts.shutdown(); } catch (Exception ignored) { }
        try { if (rec != null) rec.destroy(); } catch (Exception ignored) { }
        bg.shutdownNow();
    }
}
