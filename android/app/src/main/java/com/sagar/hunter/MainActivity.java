package com.sagar.hunter;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.webkit.WebResourceError;
import android.webkit.WebResourceResponse;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.graphics.Bitmap;

import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.io.InputStream;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;

/**
 * HUNTER: the app's pages ship inside this signed APK and are served from a private https address,
 * so only code from this APK can ever reach the phone bridge. The app is locked with fingerprint / screen lock.
 */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String HOME = "https://" + HOST + "/index.html";
    /* Old web address: used once, only to hand the saved data over to the built-in pages. */
    static final String OLD_HOST = "hunter-web.pages.dev";
    static final String MIGRATE_URL = "https://" + OLD_HOST + "/migrate";
    static final int FILE_REQ = 4242;
    static final int LOCK_REQ = 4243;
    static final int CONFIRM_REQ = 4244;
    volatile boolean confirming = false;
    private java.util.function.Consumer<Boolean> confirmCb;
    static final long LOCK_AFTER_MS = 60_000;

    WebView web;
    Bridge bridge;
    ValueCallback<Uri[]> fileCb;
    WebViewAssetLoader assets;
    final Handler main = new Handler(Looper.getMainLooper());

    View cover;
    TextView coverMsg;
    boolean locked = true, prompting = false, promptedThisStart = false;
    long stoppedAt = 0;

    volatile boolean migrating = false;
    boolean clearHist = false;
    final Runnable migrateTimeout = () -> migrationDone(false);

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.parseColor("#3B4220"));
        getWindow().setNavigationBarColor(Color.parseColor("#3B4220"));

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#F3F4EE"));
        FrameLayout root = new FrameLayout(this);
        root.addView(web);
        root.addView(cover = buildCover());
        setContentView(root);

        assets = new WebViewAssetLoader.Builder().setDomain(HOST)
                .addPathHandler("/", this::serveAsset).build();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setUserAgentString(s.getUserAgentString() + " HUNTERApp/1");

        bridge = new Bridge(this, web);
        // Phone bridge: only pages from https://HOST (main frame) can use it. No bridge at all on old WebViews.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "HunterPhone",
                    new HashSet<>(Arrays.asList("https://" + HOST, "https://" + OLD_HOST)), bridge);
        }

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assets.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (HOST.equals(u.getHost())) return false;
                if (migrating && OLD_HOST.equals(u.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                bridge.setPageUrl(url);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (clearHist && url != null && url.startsWith("https://" + HOST + "/")) { clearHist = false; view.clearHistory(); }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (migrating && req.isForMainFrame()) migrationDone(false);
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest req, WebResourceResponse res) {
                if (migrating && req.isForMainFrame()) migrationDone(false);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                Uri o = request.getOrigin();
                if (o != null && HOST.equals(o.getHost()) && !locked) request.grant(request.getResources());
                else request.deny();
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = callback;
                try {
                    Intent i = params.createIntent();
                    startActivityForResult(Intent.createChooser(i, "Choose file"), FILE_REQ);
                    return true;
                } catch (Exception e) {
                    fileCb = null;
                    return false;
                }
            }
        });

        web.setDownloadListener((url, ua, cd, mime, len) -> {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Exception ignored) { }
        });

        if (savedInstanceState != null) { web.restoreState(savedInstanceState); locked = savedInstanceState.getBoolean("locked", true); }
        else if (!prefs().getBoolean("migrated", false)) {
            migrating = true;
            main.postDelayed(migrateTimeout, 15000);
            web.loadUrl(MIGRATE_URL);
        } else web.loadUrl(HOME);
        handleIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
    }

    static final String ACT_ADD = "com.sagar.hunter.ADD_EXPENSE", ACT_OPEN = "com.sagar.hunter.OPEN_EXPENSES";
    /** Share sheet and widget: hand the item to the app's pages, which only ever pre-fill a form you confirm. */
    private void handleIntent(Intent i) {
        if (i == null) return;
        try {
            String act = i.getAction();
            org.json.JSONObject a = new org.json.JSONObject();
            if (ACT_ADD.equals(act)) a.put("type", "addExpense");
            else if (ACT_OPEN.equals(act)) a.put("type", "openExpenses");
            else if (Intent.ACTION_SEND.equals(act)) {
                String type = i.getType() == null ? "" : i.getType();
                a.put("type", "share");
                if (type.startsWith("image/")) {
                    Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
                    if (u == null) return;
                    byte[] data;
                    try (java.io.InputStream in = getContentResolver().openInputStream(u)) {
                        java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                        byte[] buf = new byte[65536]; int n, total = 0;
                        while ((n = in.read(buf)) > 0) { total += n; if (total > 15 * 1024 * 1024) throw new Exception("too large"); bo.write(buf, 0, n); }
                        data = bo.toByteArray();
                    }
                    a.put("kind", "image"); a.put("mime", type); a.put("b64", android.util.Base64.encodeToString(data, android.util.Base64.NO_WRAP));
                } else {
                    CharSequence t = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
                    if (t == null) return;
                    String s = t.toString(); if (s.length() > 4000) s = s.substring(0, 4000);
                    a.put("kind", "text"); a.put("text", s);
                }
            } else return;
            i.setAction(null);                        // handle once, not again after rotation
            bridge.setAction(a);
        } catch (Exception e) {
            android.widget.Toast.makeText(this, "HUNTER couldn't open that: " + e.getMessage(), android.widget.Toast.LENGTH_LONG).show();
        }
    }

    SharedPreferences prefs() { return getSharedPreferences("hunter", MODE_PRIVATE); }

    /** Called once the old web address handed its data over (ok) or could not (offline: tried again next start). */
    void migrationDone(boolean ok) {
        main.post(() -> {
            if (!migrating) return;
            migrating = false;
            main.removeCallbacks(migrateTimeout);
            if (ok) prefs().edit().putBoolean("migrated", true).apply();
            clearHist = true;
            web.loadUrl(HOME);
        });
    }

    /* ---------- built-in pages (assets/www) ---------- */
    private static final Map<String, String> MIME = new HashMap<>();
    static {
        MIME.put("html", "text/html"); MIME.put("js", "text/javascript"); MIME.put("mjs", "text/javascript");
        MIME.put("css", "text/css"); MIME.put("json", "application/json"); MIME.put("png", "image/png");
        MIME.put("svg", "image/svg+xml"); MIME.put("ico", "image/x-icon"); MIME.put("webp", "image/webp");
        MIME.put("woff2", "font/woff2"); MIME.put("txt", "text/plain");
    }

    private WebResourceResponse serveAsset(String path) {
        try {
            if (path == null || path.isEmpty()) path = "index.html";
            if (path.contains("..") || path.startsWith("/")) return null;
            int dot = path.lastIndexOf('.');
            String mime = MIME.get(dot < 0 ? "" : path.substring(dot + 1).toLowerCase());
            if (mime == null) mime = "application/octet-stream";
            InputStream in = getAssets().open("www/" + path);
            Map<String, String> h = new HashMap<>();
            h.put("Cache-Control", "no-store");
            h.put("X-Content-Type-Options", "nosniff");
            boolean text = mime.startsWith("text/") || mime.endsWith("json") || mime.endsWith("xml");
            return new WebResourceResponse(mime, text ? "utf-8" : null, 200, "OK", h, in);
        } catch (Exception e) {
            return null;
        }
    }

    /* ---------- app lock: fingerprint / face / screen lock ---------- */
    private View buildCover() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setGravity(Gravity.CENTER);
        c.setBackgroundColor(Color.parseColor("#3B4220"));
        c.setClickable(true);
        float dp = getResources().getDisplayMetrics().density;
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.mipmap.ic_launcher);
        c.addView(logo, new LinearLayout.LayoutParams((int) (88 * dp), (int) (88 * dp)));
        TextView t = new TextView(this);
        t.setText("HUNTER is locked");
        t.setTextColor(Color.parseColor("#F3F4EE"));
        t.setTextSize(20);
        t.setPadding(0, (int) (16 * dp), 0, (int) (4 * dp));
        c.addView(t);
        coverMsg = new TextView(this);
        coverMsg.setText("Use your fingerprint or screen lock");
        coverMsg.setTextColor(Color.parseColor("#C9CCB8"));
        coverMsg.setGravity(Gravity.CENTER);
        coverMsg.setPadding((int) (24 * dp), 0, (int) (24 * dp), (int) (20 * dp));
        c.addView(coverMsg);
        Button b = new Button(this);
        b.setText("Unlock");
        b.setOnClickListener(v -> { prompting = false; askUnlock(); });
        c.addView(b);
        Button pin = new Button(this);
        pin.setText("Use PIN / pattern");
        pin.setOnClickListener(v -> { prompting = false; askPin(); });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = (int) (12 * dp);
        c.addView(pin, lp);
        return c;
    }

    private void unlocked() {
        locked = false;
        prompting = false;
        cover.setVisibility(View.GONE);
    }

    void askUnlock() {
        if (!locked) { cover.setVisibility(View.GONE); return; }
        if (prompting) return;
        KeyguardManager km = getSystemService(KeyguardManager.class);
        if (km == null || !km.isDeviceSecure()) {
            // No screen lock on this phone: nothing to check against. Open, but say so.
            unlocked();
            android.widget.Toast.makeText(this, "Set a screen lock in Android settings to lock HUNTER", android.widget.Toast.LENGTH_LONG).show();
            return;
        }
        prompting = true;
        coverMsg.setText("Use your fingerprint or screen lock");
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                BiometricPrompt.Builder pb = new BiometricPrompt.Builder(this)
                        .setTitle("Unlock HUNTER")
                        .setSubtitle("Fingerprint or screen lock");
                if (Build.VERSION.SDK_INT >= 30)
                    pb.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
                else pb.setDeviceCredentialAllowed(true);
                pb.build().authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { unlocked(); }
                    @Override public void onAuthenticationError(int code, CharSequence msg) {
                        prompting = false;
                        if (code == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED || code == 13 /* negative button */) {
                            coverMsg.setText("Tap Unlock, or Use PIN / pattern");
                        } else {
                            coverMsg.setText("Fingerprint not available (" + msg + "). Opening PIN / pattern…");
                            askPin();
                        }
                    }
                });
            } else {
                prompting = false;
                askPin();
            }
        } catch (Exception e) {
            prompting = false;
            coverMsg.setText("Fingerprint not available. Opening PIN / pattern…");
            askPin();
        }
    }

    /** Ask for fingerprint / screen lock before something sensitive (e.g. editing AI keys). */
    @SuppressWarnings("deprecation")
    void confirmUser(String title, java.util.function.Consumer<Boolean> cb) {
        KeyguardManager km = getSystemService(KeyguardManager.class);
        if (km == null || !km.isDeviceSecure()) { cb.accept(true); return; }   // no screen lock on the phone: nothing to check against
        if (confirming) { cb.accept(false); return; }
        confirming = true; confirmCb = cb;
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                BiometricPrompt.Builder pb = new BiometricPrompt.Builder(this).setTitle(title).setSubtitle("Fingerprint or screen lock");
                if (Build.VERSION.SDK_INT >= 30)
                    pb.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
                else pb.setDeviceCredentialAllowed(true);
                pb.build().authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { confirmDone(true); }
                    @Override public void onAuthenticationError(int code, CharSequence msg) {
                        if (code == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED || code == 13) confirmDone(false);
                        else confirmWithKeyguard(km, title);
                    }
                });
            } else confirmWithKeyguard(km, title);
        } catch (Exception e) { confirmWithKeyguard(km, title); }
    }
    @SuppressWarnings("deprecation")
    private void confirmWithKeyguard(KeyguardManager km, String title) {
        try {
            Intent i = km.createConfirmDeviceCredentialIntent(title, "Enter your phone's PIN, pattern or password");
            if (i == null) { confirmDone(true); return; }
            startActivityForResult(i, CONFIRM_REQ);
        } catch (Exception e) { confirmDone(false); }
    }
    private void confirmDone(boolean ok) {
        confirming = false;
        java.util.function.Consumer<Boolean> cb = confirmCb; confirmCb = null;
        if (cb != null) cb.accept(ok);
    }

    /** Android's own screen-lock check (PIN, pattern, password; fingerprint on many phones). Works on every version. */
    @SuppressWarnings("deprecation")
    void askPin() {
        if (!locked) { cover.setVisibility(View.GONE); return; }
        KeyguardManager km = getSystemService(KeyguardManager.class);
        if (km == null || !km.isDeviceSecure()) { unlocked(); return; }
        try {
            Intent i = km.createConfirmDeviceCredentialIntent("Unlock HUNTER", "Enter your phone's PIN, pattern or password");
            if (i == null) { unlocked(); return; }
            prompting = true;
            startActivityForResult(i, LOCK_REQ);
        } catch (Exception e) {
            prompting = false;
            coverMsg.setText("Couldn't open the lock check: " + e.getMessage());
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (!locked && stoppedAt > 0 && SystemClock.elapsedRealtime() - stoppedAt > LOCK_AFTER_MS) locked = true;
    }

    @Override
    protected void onResume() {
        super.onResume();
        visible = true;
        if (!locked) { cover.setVisibility(View.GONE); return; }
        cover.setVisibility(View.VISIBLE);
        if (!promptedThisStart) { promptedThisStart = true; main.postDelayed(this::askUnlock, 350); }
    }

    @Override
    protected void onPause() {
        super.onPause();
        // hides HUNTER's screen in the recent-apps view
        if (!prompting && !confirming) cover.setVisibility(View.VISIBLE);
    }

    static volatile boolean visible = false;

    @Override
    protected void onStop() {
        super.onStop();
        visible = false;
        if (confirming) return;   // the fingerprint / PIN screen is on top: not really leaving HUNTER
        // a downloaded, verified update installs when you leave HUNTER, never while you're using it
        if (Updater.readyBuild(this) > 0 && Updater.canInstall(this) && getSharedPreferences("hunter_update", MODE_PRIVATE).getBoolean("auto", true))
            new Thread(() -> { try { Updater.install(getApplicationContext()); } catch (Exception ignored) { } }).start();
        stoppedAt = SystemClock.elapsedRealtime();
        promptedThisStart = false;
        prompting = false;
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
        outState.putBoolean("locked", locked);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == CONFIRM_REQ) { confirmDone(resultCode == RESULT_OK); return; }
        if (requestCode == LOCK_REQ) {
            prompting = false;
            if (resultCode == RESULT_OK) unlocked(); else coverMsg.setText("Tap Unlock, or Use PIN / pattern");
            return;
        }
        if (requestCode == FILE_REQ) {
            if (fileCb != null) fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            fileCb = null;
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        bridge.onPermissionResult(requestCode, grantResults);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        main.removeCallbacks(migrateTimeout);
        bridge.destroy();
        web.destroy();
        super.onDestroy();
    }
}
