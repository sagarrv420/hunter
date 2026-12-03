package com.sagar.hunter;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;

/**
 * HUNTER updates itself from its own GitHub releases.
 * Only an APK with the same package name, a higher build and the SAME signing key is ever installed.
 * It installs when you leave the app; after the first update Android 12+ lets later ones go through without a prompt.
 */
public class Updater {
    static final String PREFS = "hunter_update", CHANNEL = "hunter_updates";
    static final String ALLOWED = "^https://github\\.com/sagarrv420/hunter/releases/download/[\\w.-]+/[\\w.-]+\\.apk$";
    interface Progress { void at(int pct); }

    static File dir(Context c) { File d = new File(c.getCacheDir(), "update"); d.mkdirs(); return d; }

    /** Download + verify. Returns the build number that is ready to install. */
    static long prepare(Context c, String url, Progress p) throws Exception {
        if (url == null || !url.matches(ALLOWED)) throw new Exception("not_allowed");
        File out = new File(dir(c), "next.apk"), tmp = new File(dir(c), "next.part");
        String next = url;
        HttpURLConnection h = null;
        for (int hop = 0; hop < 6; hop++) {                           // follow GitHub's redirect to its download host, https only
            URL u = new URL(next);
            String host = u.getHost();
            if (!"https".equals(u.getProtocol()) || !(host.equals("github.com") || host.endsWith(".githubusercontent.com"))) throw new Exception("bad_host " + host);
            h = (HttpURLConnection) u.openConnection();
            h.setInstanceFollowRedirects(false); h.setConnectTimeout(20000); h.setReadTimeout(60000);
            int code = h.getResponseCode();
            if (code >= 300 && code < 400) { next = new URL(u, h.getHeaderField("Location")).toString(); h.disconnect(); continue; }
            if (code != 200) throw new Exception("download HTTP " + code);
            break;
        }
        long total = h.getContentLengthLong(), done = 0;
        if (total > 150L * 1024 * 1024) throw new Exception("too_large");
        try (InputStream in = h.getInputStream(); OutputStream os = new FileOutputStream(tmp)) {
            byte[] buf = new byte[65536]; int n, last = -1;
            while ((n = in.read(buf)) > 0) {
                os.write(buf, 0, n); done += n;
                if (done > 150L * 1024 * 1024) throw new Exception("too_large");
                int pct = total > 0 ? (int) (done * 100 / total) : -1;
                if (p != null && pct != last && pct % 5 == 0) { last = pct; p.at(pct); }
            }
        } finally { h.disconnect(); }
        long build = verify(c, tmp);
        if (out.exists()) out.delete();
        if (!tmp.renameTo(out)) throw new Exception("save_failed");
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong("build", build).apply();
        return build;
    }

    /** Same package, newer build, same signing key as the app that is running. */
    @SuppressWarnings("deprecation")
    static long verify(Context c, File apk) throws Exception {
        PackageManager pm = c.getPackageManager();
        int flags = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo next = pm.getPackageArchiveInfo(apk.getPath(), flags), mine = pm.getPackageInfo(c.getPackageName(), flags);
        if (next == null) throw new Exception("not an app");
        if (!c.getPackageName().equals(next.packageName)) throw new Exception("different app: " + next.packageName);
        long nv = Build.VERSION.SDK_INT >= 28 ? next.getLongVersionCode() : next.versionCode, mv = Build.VERSION.SDK_INT >= 28 ? mine.getLongVersionCode() : mine.versionCode;
        if (nv <= mv) throw new Exception("not newer (" + nv + " vs " + mv + ")");
        if (!Arrays.equals(signers(next), signers(mine))) throw new Exception("signed with a different key");
        return nv;
    }
    @SuppressWarnings("deprecation")
    private static Signature[] signers(PackageInfo pi) {
        if (Build.VERSION.SDK_INT >= 28 && pi.signingInfo != null)
            return pi.signingInfo.hasMultipleSigners() ? pi.signingInfo.getApkContentsSigners() : pi.signingInfo.getSigningCertificateHistory();
        return pi.signatures;
    }

    static long readyBuild(Context c) {
        File f = new File(dir(c), "next.apk");
        return f.exists() ? c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong("build", 0) : 0;
    }
    static boolean canInstall(Context c) { return Build.VERSION.SDK_INT < 26 || c.getPackageManager().canRequestPackageInstalls(); }
    /** Android 12+: no prompt when HUNTER itself installed the current version. */
    static boolean silent(Context c) {
        if (Build.VERSION.SDK_INT < 31) return false;
        try { return c.getPackageName().equals(c.getPackageManager().getInstallSourceInfo(c.getPackageName()).getInstallingPackageName()); }
        catch (Exception e) { return false; }
    }

    /** Hand the verified APK to Android's installer. */
    static void install(Context c) throws Exception {
        File f = new File(dir(c), "next.apk");
        if (!f.exists()) throw new Exception("nothing_ready");
        verify(c, f);                                                    // check again right before installing
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        sp.setAppPackageName(c.getPackageName());
        if (Build.VERSION.SDK_INT >= 31) sp.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = pi.createSession(sp);
        try (PackageInstaller.Session s = pi.openSession(id)) {
            try (InputStream in = new FileInputStream(f); OutputStream os = s.openWrite("hunter.apk", 0, f.length())) {
                byte[] buf = new byte[65536]; int n; while ((n = in.read(buf)) > 0) os.write(buf, 0, n); s.fsync(os);
            }
            Intent done = new Intent(c, UpdateReceiver.class).setPackage(c.getPackageName());
            int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(c, 7001, done, fl).getIntentSender());
        }
    }

    static void notify(Context c, String title, String text, PendingIntent tap) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        if (nm.getNotificationChannel(CHANNEL) == null) nm.createNotificationChannel(new NotificationChannel(CHANNEL, "App updates", NotificationManager.IMPORTANCE_DEFAULT));
        Notification.Builder b = new Notification.Builder(c, CHANNEL).setSmallIcon(android.R.drawable.stat_sys_download_done)
                .setContentTitle(title).setContentText(text).setAutoCancel(true);
        if (tap != null) b.setContentIntent(tap);
        nm.notify(7002, b.build());
    }
}
