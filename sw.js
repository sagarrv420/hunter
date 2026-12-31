// HUNTER service worker: caches the app shell so it opens instantly and offline.
// AI requests (other domains) always go straight to the network.
const CACHE = "hunter-v1.1";
const SHELL = ["./", "index.html", "app.js", "bike.js", "tools.js", "phone.js", "ledger.js", "expenses.js", "home-loan.js", "sync.js", "ui.js", "look.js", "manifest.json", "icon-192.png", "icon-512.png", "fonts/fonts.css", "fonts/anek-latin-variable.woff2"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  // network first (so updates show up), cache as fallback when offline
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match("index.html"))));
});
