/* HUNTER one-time carry-over. Opened only by the HUNTER Android app (v1.1+) inside its own WebView:
   hands this app's saved data to the phone app so it can move to its built-in pages, then clears it here.
   In a normal browser it does nothing. */
"use strict";
(function () {
  const H = window.HunterPhone;
  const out = document.getElementById("m");
  if (!H || typeof H.postMessage !== "function") { if (out) out.textContent = "Nothing to do here."; return; }
  const data = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith("hunter.")) data[k] = localStorage.getItem(k); }
  H.onmessage = ev => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (m.id === "migrate" && m.ok) { try { Object.keys(data).forEach(k => localStorage.removeItem(k)); } catch {} }
  };
  H.postMessage(JSON.stringify({ id: "migrate", method: "migrate", args: { data } }));
})();
