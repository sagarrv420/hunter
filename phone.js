/* HUNTER phone layer. Active only inside the HUNTER Android app (window.HunterPhone).
   PRIVACY RULE: phone data (SMS, contacts, calls, notifications, files, location) is shown on screen
   and kept on this phone only. It is never sent to cloud AIs (Groq/Gemini/OpenRouter). Analysis of
   phone data is allowed only with the owner's own laptop brain (AnythingLLM / Ollama). */
"use strict";
/* Android only injects window.HunterPhone into pages from HUNTER's own address (checked by Android, per frame). */
const HPO = window.HunterPhone;
const NATIVE = !!(HPO && typeof HPO.postMessage === "function");

/* ---------- bridge ---------- */
const hpWait = {};
let hpSeq = 0;
const hpListeners = {};
if (NATIVE) HPO.onmessage = ev => {
  let m; try { m = JSON.parse(ev.data); } catch { return; }
  if (m.evt){ (hpListeners[m.evt] || []).forEach(f => f(m.data)); return; }
  const w = hpWait[m.id]; if (!w) return; delete hpWait[m.id];
  m.ok ? w.ok(m.data) : w.no(new Error(m.error || "no reply"));
};
function hp(method, args){
  return new Promise((ok, no) => {
    if (!NATIVE) return no(new Error("Only in the HUNTER Android app"));
    const id = "hp" + (++hpSeq) + "_" + Date.now();
    hpWait[id] = { ok, no };
    HPO.postMessage(JSON.stringify({ id, method, args: args || {} }));
  });
}
window.hp = hp;

/* One-time carry-over: data the app kept under its old web address is handed over by Android once,
   after the app switched to its built-in pages. Only fills items that aren't here yet. */
if (NATIVE) hp("migrateTake").then(d => {
  if (!d || typeof d !== "object") return;
  let n = 0;
  for (const k of Object.keys(d)) if (k.startsWith("hunter.") && typeof d[k] === "string" && localStorage.getItem(k) === null){ localStorage.setItem(k, d[k]); n++; }
  hp("migrateDone").catch(() => {});
  if (n) location.reload();
}).catch(() => {});

/* ---------- tools tab entry (web + app) ---------- */
document.head.insertAdjacentHTML("beforeend", "<style>.pcard .it{padding:8px 0}.otp{font-size:26px;font-weight:800;letter-spacing:3px;color:var(--accent)}.perm{display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid var(--line)}.perm:first-child{border-top:0}.perm span{flex:1}</style>");

const PERMS = [["contacts", "Contacts"], ["call", "Make calls"], ["calllog", "Call history"], ["sms", "Read SMS"], ["smssend", "Send SMS"], ["calendar", "Calendar"], ["notify", "Notifications"], ["location", "Location"], ["mic", "Microphone"], ["media", "Photos & files"]];
async function phonePanel(){
  const TV = document.getElementById("toolsView");
  if (!NATIVE){
    TV.innerHTML = `<button class="back" data-back>‹ Tools</button><div class="panel"><h2>📱 Phone</h2>
      <div class="card"><div class="sub">Phone access (calls, SMS, contacts, alarms, notifications, torch, files) works in the <b>HUNTER Android app</b>, not in Chrome.</div>
      <div class="inline"><a class="btn primary" style="text-decoration:none" href="https://github.com/sagarrv420/hunter/releases/latest/download/hunter.apk">⬇ Download HUNTER app (APK)</a></div>
      <div class="hint">After downloading: open it → allow "Install unknown apps" for Chrome → Install. To move your data: Settings → Backup → Back up now here, then Restore backup in the app.</div></div></div>`;
    TV.querySelector("[data-back]").onclick = () => openPanel("home");
    return;
  }
  let st = {}; try { st = await hp("status"); } catch {}
  TV.innerHTML = `<button class="back" data-back>‹ Tools</button><div class="panel"><h2>📱 Phone</h2>
    <div class="card"><h3>Quick actions</h3><div class="chips">
      ${[["🔋 Battery", "battery"], ["🔑 Latest OTP", "show my otp"], ["💬 Last 5 SMS", "show last 5 sms"], ["📞 Missed calls", "missed calls"], ["🔔 Notifications", "show notifications"], ["📍 Where am I", "where am i"], ["🗓 Today", "my schedule today"], ["🔦 Torch on", "torch on"], ["🔦 Off", "torch off"]].map(([l, c]) => `<button class="chipb" data-cmd="${c}">${l}</button>`).join("")}
    </div></div>
    <div class="card" style="margin-top:10px"><h3>Say or type in Chat</h3><div class="sub">
      • call Ravi · text Priya saying I'm on the way<br>• show my OTP · last 3 SMS from HDFC · missed calls<br>• Ravi's number · set alarm 6:30 am · timer 10 min<br>• open YouTube · torch on · battery · where am I<br>• add meeting with team tomorrow 3pm · my schedule today<br>• find file invoice · show notifications<br>• summarise my SMS today <i>(uses your laptop brain only)</i></div></div>
    <div class="card" style="margin-top:10px"><h3>Permissions</h3>
      ${PERMS.map(([k, l]) => `<div class="perm"><span>${l}</span>${st[k] ? '<b style="color:var(--ok)">✓</b>' : `<button class="btn" data-perm="${k}">Allow</button>`}</div>`).join("")}
      <div class="perm"><span>Read notifications</span>${st.notifAccess ? '<b style="color:var(--ok)">✓</b>' : '<button class="btn" data-notifacc>Open settings</button>'}</div>
      <div class="hint">🔒 Phone data stays on this phone. Cloud AIs (Groq, Gemini) never receive your SMS, contacts, calls or notifications. Phone results in Chat delete themselves: OTPs after 15 minutes, everything else after 24 hours. Sending SMS, calling and adding calendar events always show an Android confirmation first.</div></div></div>`;
  TV.querySelector("[data-back]").onclick = () => openPanel("home");
  TV.querySelectorAll("[data-perm]").forEach(b => b.onclick = async () => { try { await hp("perm", { groups: [b.dataset.perm] }); } catch (e) { toast("Not allowed: " + e.message); } phonePanel(); });
  const na = TV.querySelector("[data-notifacc]"); if (na) na.onclick = () => { hp("notifAccess"); toast("Turn on HUNTER, then come back"); };
  TV.querySelectorAll("[data-cmd]").forEach(b => b.onclick = () => { document.querySelector('nav button[data-v="chatView"]').click(); window.hunterIntercept(b.dataset.cmd); });
}
/* ---------- Photos: your gallery, on the phone only ---------- */
document.head.insertAdjacentHTML("beforeend", `<style>
.ph-albums{display:flex;gap:6px;overflow-x:auto;padding:2px 0 10px;scrollbar-width:none}
.ph-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
.ph-grid button{aspect-ratio:1;border:0;padding:0;border-radius:10px;overflow:hidden;background:var(--panel2)}
.ph-grid button.sel{outline:3px solid var(--brand);outline-offset:-3px}
.ph-grid img{width:100%;height:100%;object-fit:cover;display:block}
.ph-sheet{position:fixed;left:10px;right:10px;bottom:calc(84px + env(safe-area-inset-bottom));background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:12px;display:flex;gap:12px;align-items:center;box-shadow:0 8px 30px rgba(0,0,0,.25);z-index:30}
.ph-sheet img{width:64px;height:64px;border-radius:10px;object-fit:cover}
.ph-sheet .inline{margin:6px 0 0}
</style>`);
const PH = { items: [], total: 0, albums: [], album: "", sel: null, busy: false };
async function photosLoad(more){
  if (PH.busy) return; PH.busy = true;
  try{
    const r = await hp("photos", { offset: more ? PH.items.length : 0, limit: 30, album: PH.album });
    if (!more){ PH.items = []; if (r.albums) PH.albums = r.albums; }
    PH.items = PH.items.concat(r.items || []); PH.total = r.total || 0;
  } finally { PH.busy = false; }
}
async function photosPanel(first){
  if (!NATIVE){
    TV.innerHTML = backBtn + `<div class="panel"><h2>🖼️ Photos</h2><div class="card"><div class="sub">Your gallery opens in the <b>HUNTER Android app</b>. In a browser, use 📎 in Chat or Image Studio to pick a photo.</div></div></div>`;
    return bindTools();
  }
  if (first){
    TV.innerHTML = backBtn + `<div class="panel"><h2>🖼️ Photos</h2><div class="sub">Loading your gallery…</div></div>`; bindTools();
    try { await photosLoad(false); }
    catch (e){
      TV.innerHTML = backBtn + `<div class="panel"><h2>🖼️ Photos</h2><div class="card"><div class="sub">${e.message === "permission_denied" ? "HUNTER needs permission to see your photos." : "Couldn't open the gallery: " + esc(e.message)}</div><div class="inline"><button class="btn primary" data-phretry>Allow photos</button></div></div></div>`;
      bindTools(); TV.querySelector("[data-phretry]").onclick = () => photosPanel(true); return;
    }
  }
  const chips = [["", "All"]].concat(PH.albums.map(a => [a.name, a.name + " · " + a.count]));
  const sel = PH.sel;
  TV.innerHTML = backBtn + `<div class="panel"><h2>🖼️ Photos</h2>
    <div class="sub" style="margin-bottom:8px">${PH.total} photos. They stay on this phone: nothing is uploaded unless you share it or save an edit.</div>
    <div class="ph-albums">${chips.map(([k, l]) => `<button class="chipb ${PH.album === k ? "on" : ""}" data-alb="${esc(k)}">${esc(l)}</button>`).join("")}</div>
    <div class="ph-grid">${PH.items.map((p, i) => `<button data-ph="${i}" class="${sel === i ? "sel" : ""}" aria-label="${esc(p.name || "Photo")}">${p.thumb ? `<img src="${p.thumb}" alt="" loading="lazy">` : ""}</button>`).join("")}</div>
    ${PH.items.length < PH.total ? `<div class="inline" style="justify-content:center;margin:12px 0 ${sel !== null ? 110 : 0}px"><button class="btn" data-phmore>Show more</button></div>` : `<div style="height:${sel !== null ? 110 : 0}px"></div>`}
    ${sel !== null && PH.items[sel] ? `<div class="ph-sheet"><img src="${PH.items[sel].thumb}" alt=""><div style="flex:1;min-width:0">
      <div style="font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(PH.items[sel].name || "")}</div>
      <div class="sub">${esc(PH.items[sel].album || "")} · ${new Date(PH.items[sel].date).toLocaleDateString()}</div>
      <div class="inline"><button class="btn primary" data-phact="edit">Edit</button><button class="btn" data-phact="open">Open</button><button class="btn" data-phact="share">Share</button></div></div></div>` : ""}
  </div>`;
  bindTools();
  TV.querySelectorAll("[data-alb]").forEach(b => b.onclick = async () => { PH.album = b.dataset.alb; PH.sel = null; await photosLoad(false).catch(e => toast(e.message)); photosPanel(); });
  TV.querySelectorAll("[data-ph]").forEach(b => b.onclick = () => { const i = +b.dataset.ph; PH.sel = PH.sel === i ? null : i; photosPanel(); });
  const more = TV.querySelector("[data-phmore]"); if (more) more.onclick = async () => { more.disabled = true; await photosLoad(true).catch(e => toast(e.message)); photosPanel(); };
  TV.querySelectorAll("[data-phact]").forEach(b => b.onclick = async () => {
    const p = PH.items[PH.sel]; if (!p) return;
    try{
      if (b.dataset.phact === "open") await hp("openFile", { uri: p.uri, mime: p.mime || "image/*" });
      if (b.dataset.phact === "share") await hp("shareUri", { uri: p.uri, mime: p.mime || "image/*" });
      if (b.dataset.phact === "edit"){
        b.disabled = true; b.textContent = "Opening…";
        const r = await hp("photo", { uri: p.uri, max: 2048 });
        const bin = atob(r.b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        PH.sel = null; loadIntoEditor(new Blob([u8], { type: "image/jpeg" }));
      }
    }catch(e){ toast(e.message === "permission_denied" ? "Photos permission needed" : "Couldn't do that: " + e.message); if (b.dataset.phact === "edit") photosPanel(); }
  });
}

// add tiles to tools home
const _renderTools = renderTools;
renderTools = function(){
  if (currentPanel === "phone") return phonePanel();
  if (currentPanel === "photos") return photosPanel(!PH.items.length);
  _renderTools();
  if (currentPanel === "home"){
    const g = document.querySelector("#toolsView .tgrid");
    if (g){ g.insertAdjacentHTML("afterbegin", `<button class="tile" data-go="phone"><i>📱</i><b>Phone</b><span>${NATIVE ? "Calls, SMS, alarms, torch…" : "Get the Android app"}</span></button><button class="tile" data-go="photos"><i>🖼️</i><b>Photos</b><span>Your gallery: edit, open, share</span></button>`);
      g.querySelector('[data-go="phone"]').onclick = () => openPanel("phone");
      g.querySelector('[data-go="photos"]').onclick = () => { PH.sel = null; openPanel("photos"); }; }
  }
};
renderTools();

if (NATIVE){
  /* ---------- native voice (WebView has no Web Speech API) ---------- */
  hpListeners.partial = [];
  listenOnce = function(lang, onInterim){
    const f = t => onInterim && onInterim(t);
    hpListeners.partial = [f];
    listenOnce.current = { stop(){ hp("listenStop").catch(() => {}); }, abort(){ hp("listenCancel").catch(() => {}); } };
    return hp("listen", { lang }).then(t => { hpListeners.partial = []; return (t || "").trim(); }, e => { hpListeners.partial = []; throw e; });
  };
  speak = function(text){ return hp("speak", { text: plain(text), lang: S.voiceLang, rate: S.rate || 1 }).catch(() => {}); };
  window.speechSynthesis && (window.speechSynthesis.cancel = () => hp("stopSpeak").catch(() => {}));

  /* ---------- downloads & sharing go through Android ---------- */
  const blobToB64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = no; r.readAsDataURL(b); });
  downloadBlob = async (blob, name) => { try { await hp("save", { name, mime: blob.type || "application/octet-stream", b64: await blobToB64(blob) }); toast("Saved to " + (String(blob.type).startsWith("image/") ? "Pictures" : "Downloads") + "/HUNTER"); } catch (e) { toast("Save failed: " + e.message); } };
  shareOrDownload = async (blob, name) => { try { await hp("share", { name, mime: blob.type || "application/octet-stream", b64: await blobToB64(blob) }); } catch (e) { toast("Share failed: " + e.message); } };
  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function(){
    if (this.download && /^(blob:|data:)/.test(this.href)){ fetch(this.href).then(r => r.blob()).then(b => downloadBlob(b, this.download)); return; }
    return origClick.call(this);
  };

  /* ---------- native reminders (no ntfy app needed) ---------- */
  scheduleReminder = async function(task){
    if (!task.due || task.due < Date.now() + 30000) return;
    try { await hp("remind", { rid: task.id, at: task.due, title: "HUNTER reminder", text: task.text }); task.native = true; saveTasks(); }
    catch (e) { toast("Reminder not set: " + e.message); }
  };

  /* ---------- phone commands ---------- */
  const prevIntercept = window.hunterIntercept;
  window.hunterIntercept = async (text, voice) => {
    try { if (await phoneCommand(text.trim(), voice)) return true; }
    catch (e) {
      const last = chat.filter(x => x.role === "user").pop(), u = last && last.private && last.content === text ? null : text;
      if (e.message === "cancelled"){ phoneOut(u, "Cancelled."); return true; }
      phoneOut(u, "⚠️ " + esc(e.message === "permission_denied" ? "Permission not given. Tools → Phone → Allow." : e.message), voice ? "Sorry, that didn't work." : null); return true;
    }
    return prevIntercept ? prevIntercept(text, voice) : false;
  };
}

/* buttons inside phone results (read values from data attributes, never run text as code) */
document.getElementById("msgs").addEventListener("click", e => {
  const b = e.target.closest("[data-pa]"); if (!b) return;
  const v = b.dataset.v || "";
  if (b.dataset.pa === "copy"){ navigator.clipboard.writeText(v); toast("Copied"); }
  if (b.dataset.pa === "call" && /^[+\d][\d\s()-]{2,}$/.test(v)) window.hunterIntercept("call " + v);
  if (b.dataset.pa === "url" && /^https:\/\/maps\.google\.com\//.test(v)) hp("openUrl", { url: v });
  if (b.dataset.pa === "file" && /^content:\/\//.test(v)) hp("openFile", { uri: v, mime: b.dataset.m || "*/*" });
});

/* ---------- update check: is a newer build of THIS app (main or Test) on GitHub? ---------- */
const UPD = { repo: "sagarrv420/hunter", key: "hunter.update" };
window.hunterUpdate = null;
async function checkUpdate(manual){
  if (!NATIVE) return null;
  const st = await hp("status"), test = String(st.pkg || "").endsWith(".test");
  const tag = test ? "android-test" : "android-latest", mine = +st.versionCode || 0;
  const cache = LS.get(UPD.key, {});
  let rel = cache.tag === tag && Date.now() - (cache.at || 0) < 6 * 3600000 && !manual ? cache.rel : null;
  if (!rel){
    const r = await fetch(`https://api.github.com/repos/${UPD.repo}/releases/tags/${tag}`, { headers: { Accept: "application/vnd.github+json" }, credentials: "omit" });
    if (!r.ok) throw new Error("GitHub said " + r.status);
    const j = await r.json(), asset = (j.assets || []).find(a => /\.apk$/.test(a.name));
    rel = { build: +((j.name || "").match(/build (\d+)/) || [])[1] || 0, url: asset ? asset.browser_download_url : "", sha: (j.body || "").match(/[0-9a-f]{40}/)?.[0] || "" };
    LS.set(UPD.key, { tag, at: Date.now(), rel });
  }
  const ok = /^https:\/\/github\.com\/sagarrv420\/hunter\/releases\/download\/[\w.-]+\/[\w.-]+\.apk$/.test(rel.url);
  window.hunterUpdate = rel.build > mine && ok ? { build: rel.build, mine, url: rel.url, test, ready: 0, pct: -1 } : null;
  if (window.hunterUpdate) prepareUpdate();
  if (manual) toast(window.hunterUpdate ? `Build ${rel.build} is ready (you have ${mine})` : `You're up to date (build ${mine})`);
  if (typeof renderHome === "function" && document.getElementById("homeView").classList.contains("active")) renderHome();
  return { mine, latest: rel.build, test };
}
window.hunterCheckUpdate = checkUpdate;
/* download + verify in the background; Android installs it when you leave HUNTER */
let preparing = false;
async function prepareUpdate(){
  const u = window.hunterUpdate; if (!u || preparing) return;
  const st = await hp("updateStatus").catch(() => null);
  if (st && st.ready >= u.build){ Object.assign(u, { ready: st.ready, canInstall: st.canInstall, silent: st.silent }); return paintHomeIfVisible(); }
  preparing = true;
  hpListeners.updProgress = [p => { u.pct = +p; paintHomeIfVisible(); }];
  try { const r = await hp("updatePrepare", { url: u.url }); Object.assign(u, { ready: r.ready, canInstall: r.canInstall, silent: r.silent }); }
  catch (e) { u.error = e.message; }
  finally { preparing = false; hpListeners.updProgress = []; paintHomeIfVisible(); }
}
window.hunterInstallUpdate = async () => {
  try { await hp("updateInstall"); toast("Installing… HUNTER will restart"); }
  catch (e) { toast(e.message === "allow_installs" ? "Turn on 'Allow from this source' for HUNTER, then come back and tap again." : "Couldn't install: " + e.message); }
};
function paintHomeIfVisible(){ if (typeof renderHome === "function" && document.getElementById("homeView").classList.contains("active")) renderHome(); }
/* after an update: say so once */
if (NATIVE) hp("status").then(st => { const last = LS.get("hunter.lastBuild", 0), now = +st.versionCode || 0;
  if (last && now > last) setTimeout(() => toast("Updated to build " + now + " ✓"), 1200); LS.set("hunter.lastBuild", now); }).catch(() => {});
(function verUi(){
  const info = document.getElementById("verInfo"), btn = document.getElementById("verCheck"); if (!info || !btn) return;
  if (!NATIVE){ info.textContent = "You're using the web version: it always runs the latest pages. Android app updates are at github.com/sagarrv420/hunter/releases."; btn.hidden = true; return; }
  hp("status").then(st => { const t = (String(st.pkg).endsWith(".test") ? "HUNTER Test" : "HUNTER") + " · build " + st.versionCode;
    info.textContent = t + " (" + st.versionName + ")"; const f = document.getElementById("verFoot"); if (f) f.textContent = t; }).catch(() => {});
  btn.onclick = async () => { btn.disabled = true; try { await checkUpdate(true); } catch (e) { toast("Couldn't check: " + e.message); } btn.disabled = false; };
  btn.insertAdjacentHTML("afterend", `<label style="display:flex;gap:10px;align-items:center;margin-top:10px;font-size:14px"><input type="checkbox" id="updAuto" style="width:20px;height:20px" ${S.autoUpdate === false ? "" : "checked"}> Install updates automatically when I leave HUNTER</label>`);
  const au = document.getElementById("updAuto"); au.onchange = () => { S.autoUpdate = au.checked; saveS(); hp("updateAuto", { on: au.checked }).catch(() => {}); };
})();
if (NATIVE) setTimeout(() => checkUpdate(false).catch(() => {}), 2500);
document.addEventListener("visibilitychange", () => { if (NATIVE && document.visibilityState === "visible") checkUpdate(false).catch(() => {}); });

/* privacy: phone results are deleted from this phone automatically (OTPs after 15 minutes, everything else after 24 hours) */
function purgePrivate(){
  const now = Date.now(), before = chat.length;
  chat = chat.filter(m => !m.private || (now - m.t) < (m.otp ? 15 * 60000 : 24 * 3600000));
  if (chat.length !== before){ saveChat(); renderChat(); }
}
purgePrivate(); setInterval(purgePrivate, 60000);

/* chat output for phone results: private (never sent to AI) */
function phoneOut(userText, html, say, otp){
  if (userText) chat.push({ role: "user", content: userText, t: Date.now(), private: true, otp: !!otp });
  chat.push({ role: "phone", html, content: "", t: Date.now(), private: true, otp: !!otp });
  saveChat(); renderChat();
  if (say) speak(say);
}
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : new Date(t).toLocaleDateString(); };
const fmtT = t => new Date(t).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
function confirmSheet(title, detail){
  return new Promise(ok => {
    const wrap = document.createElement("div");
    wrap.style.cssText = "position:fixed;inset:0;background:#000a;z-index:30;display:flex;align-items:flex-end";
    wrap.innerHTML = `<div style="width:100%;background:var(--panel);border-top-left-radius:16px;border-top-right-radius:16px;padding:16px 16px calc(16px + env(safe-area-inset-bottom))">
      <b style="font-size:16px">${esc(title)}</b><div class="sub" style="margin:8px 0 14px;white-space:pre-wrap">${esc(detail)}</div>
      <div class="inline"><button class="btn primary" style="flex:1;padding:12px" data-y>Confirm</button><button class="btn" style="flex:1;padding:12px" data-n>Cancel</button></div></div>`;
    wrap.querySelector("[data-y]").onclick = () => { wrap.remove(); ok(true); };
    wrap.querySelector("[data-n]").onclick = () => { wrap.remove(); ok(false); };
    document.body.appendChild(wrap);
  });
}
async function pickContact(name){
  const list = await hp("contacts", { q: name, limit: 8 });
  if (!list.length) throw new Error("No contact named \"" + name + "\"");
  const exact = list.filter(c => c.name.toLowerCase() === name.toLowerCase());
  if (exact.length === 1 || list.length === 1) return (exact[0] || list[0]);
  return new Promise(ok => sheet("Which " + name + "?", list.map(c => [c.name + " · " + c.number, () => ok(c)])));
}
function parseTime(s){
  const m = s.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/i); if (!m) return null;
  let h = +m[1]; const min = +(m[2] || 0); const ap = (m[3] || "").toLowerCase();
  if (ap.startsWith("p") && h < 12) h += 12; if (ap.startsWith("a") && h === 12) h = 0;
  if (/morning/.test(s) && h === 12) h = 0; if (/(evening|night)/.test(s) && h < 12) h += 12;
  return h > 23 || min > 59 ? null : { h, min };
}
const PRIVATE_BRAINS = ["anythingllm", "ollama"];
async function privateAnalyse(question, dataText){
  for (const p of PRIVATE_BRAINS){
    if (!PROV[p] || !PROV[p].ready()) continue;
    if (p === "anythingllm" ? !(await pingALM()) : !(await pingLaptop())) continue;
    let out = ""; const msgs = [{ role: "system", content: "You are HUNTER. Analyse the owner's private phone data. Be concise." }, { role: "user", content: question + "\n\nDATA:\n" + dataText.slice(0, 12000) }];
    await withTimeout(sig => p === "anythingllm" ? streamALM(msgs, t => out += t, sig) : streamOpenAI(p, msgs, t => out += t, sig), 120000);
    return stripThink(out);
  }
  throw new Error("For privacy, phone data is analysed only by your laptop brain, and it's offline. Turn on the laptop (AnythingLLM + Tailscale) and try again.");
}

async function phoneCommand(t, voice){
  const l = t.toLowerCase().replace(/[?!.]+$/, "");
  let m;

  // photos / gallery
  if (/^(show|open)( me)?( my)? (photos|pictures|pics|gallery)$|^(my )?(photos|gallery)$/.test(l)){
    document.querySelector('nav button[data-v="toolsView"]').click(); PH.sel = null; openPanel("photos"); return true;
  }

  // OTP
  if (/\b(otp|verification code|one time password)\b/.test(l)){
    const list = await hp("sms", { limit: 30 });
    const hit = list.find(s => /\b(otp|code|verification|password)\b/i.test(s.body) && /\b\d{4,8}\b/.test(s.body));
    if (!hit) { phoneOut(t, "No OTP found in your recent SMS.", voice ? "No OTP found." : null); return true; }
    const code = hit.body.match(/\b\d{4,8}\b/)[0];
    phoneOut(t, `<div class="otp">${code}</div><div class="sub">${esc(hit.from)} · ${ago(hit.date)}</div><div class="sub" style="margin-top:6px">${esc(hit.body.slice(0, 200))}</div><div class="inline"><button class="btn" data-pa="copy" data-v="${code}">Copy</button></div>`, voice ? "Your OTP is " + code.split("").join(" ") : null, true);
    return true;
  }
  // summarise / analyse phone data → laptop brain only
  if ((m = l.match(/^(summari[sz]e|analy[sz]e|explain)\b.*\b(sms|messages|notifications|calls)\b/))){
    const kind = m[2];
    let data;
    if (kind === "notifications") data = (await hp("notifs", { limit: 40 })).map(n => n.app + " | " + n.title + " | " + n.text).join("\n");
    else if (kind === "calls") data = (await hp("calllog", { limit: 30 })).map(c => (c.name || c.number) + " " + c.type + " " + fmtT(c.date) + " " + c.duration + "s").join("\n");
    else data = (await hp("sms", { limit: 40, since: /today/.test(l) ? new Date().setHours(0, 0, 0, 0) : 0 })).map(s => s.from + " | " + fmtT(s.date) + " | " + s.body).join("\n");
    phoneOut(t, "🔒 Analysing on your laptop brain…");
    const ans = await privateAnalyse(t, data || "(no data)");
    phoneOut(null, "🔒 <i>Laptop brain</i><br>" + md(ans), voice ? ans.slice(0, 300) : null);
    return true;
  }
  // SMS list
  if ((m = l.match(/^(?:show|read|check|what are)?\s*(?:my\s+)?(?:last|latest|recent|new)?\s*(\d+)?\s*(?:sms|messages|texts)(?:\s+from\s+(.+))?$/))){
    const n = Math.min(+(m[1] || 5), 30); const from = m[2];
    let list = await hp("sms", { limit: from ? 200 : n });
    if (from) list = list.filter(s => (s.from + " " + s.body).toLowerCase().includes(from)).slice(0, n);
    phoneOut(t, list.length ? list.map(s => `<div class="it"><b>${esc(s.from)}</b> <span class="sub">${ago(s.date)}</span><div>${esc(s.body)}</div></div>`).join("") : "No messages found.",
      voice ? (list.length ? list.length + " messages. Latest from " + list[0].from + ": " + list[0].body.slice(0, 120) : "No messages.") : null);
    return true;
  }
  // send SMS
  if ((m = t.match(/^(?:send\s+(?:a\s+)?(?:text|sms|message)\s+to|text|sms|message)\s+(.+?)\s+(?:saying|that|:|-)\s*(.+)$/i))){
    const who = m[1].trim(), msg = m[2].trim();
    const c = /^[+\d][\d\s-]{5,}$/.test(who) ? { name: who, number: who } : await pickContact(who);
    await hp("smsSend", { number: c.number, name: c.name, text: msg });   // Android shows its own confirmation
    phoneOut(t, "✅ SMS sent to <b>" + esc(c.name) + "</b>", voice ? "Message sent to " + c.name : null);
    return true;
  }
  // call history
  if (/\b(missed calls?|recent calls|call log|call history|who called)\b/.test(l)){
    const list = await hp("calllog", { limit: 10, type: /missed/.test(l) ? "missed" : "" });
    const icon = { incoming: "↙️", outgoing: "↗️", missed: "❌" };
    phoneOut(t, list.length ? list.map(c => `<div class="it">${icon[c.type] || "📞"} <b>${esc(c.name || c.number)}</b> <span class="sub">${ago(c.date)}${c.duration ? " · " + Math.round(c.duration / 60) + " min" : ""}</span></div>`).join("") : "No calls found.",
      voice ? (list.length ? list.length + " calls. Latest: " + (list[0].name || list[0].number) + ", " + ago(list[0].date) : "No calls.") : null);
    return true;
  }
  // call
  if ((m = l.match(/^(?:call|dial|phone|ring)\s+(.+)$/))){
    const who = m[1].replace(/\b(please|now|on (his|her) (phone|mobile))\b/g, "").trim();
    const c = /^[+\d][\d\s-]{5,}$/.test(who) ? { name: who, number: who } : await pickContact(who);
    await hp("call", { number: c.number, name: c.name });   // Android shows its own confirmation
    phoneOut(t, "📞 Calling <b>" + esc(c.name) + "</b>…");
    return true;
  }
  // contact lookup
  if ((m = l.match(/^(?:what(?:'s| is)\s+|find\s+|show\s+|get\s+)?(.+?)(?:'s|s')\s+(?:number|phone|contact|mobile)$/)) || (m = l.match(/^(?:number|contact|phone number)\s+(?:of|for)\s+(.+)$/))){
    const list = await hp("contacts", { q: m[1].trim(), limit: 10 });
    phoneOut(t, list.length ? list.map(c => `<div class="it"><b>${esc(c.name)}</b> · ${esc(c.number)} <button class="btn" data-pa="call" data-v="${esc(c.number)}">Call</button></div>`).join("") : "No contact found.",
      voice ? (list.length ? list[0].name + ": " + list[0].number.split("").join(" ") : "No contact found.") : null);
    return true;
  }
  // battery
  if (/\bbattery\b/.test(l)){
    const b = await hp("battery");
    phoneOut(t, `🔋 <b>${b.percent}%</b>${b.charging ? " · charging" : ""} · ${b.tempC}°C`, voice ? "Battery is at " + b.percent + " percent" + (b.charging ? ", charging." : ".") : null);
    return true;
  }
  // torch
  if ((m = l.match(/\b(torch|flash ?light)\b/))){
    const on = !/\boff\b/.test(l);
    await hp("torch", { on });
    phoneOut(t, "🔦 Torch " + (on ? "on" : "off"));
    return true;
  }
  // alarm
  if (/\b(alarm|wake me)\b/.test(l)){
    const tm = parseTime(l.replace(/.*?\b(at|for)\b/, "") || l);
    if (!tm) throw new Error("Tell me a time, like: set alarm 6:30 am");
    await hp("alarm", { hour: tm.h, minute: tm.min, label: "HUNTER" });
    const txt = (tm.h % 12 || 12) + ":" + String(tm.min).padStart(2, "0") + (tm.h < 12 ? " AM" : " PM");
    phoneOut(t, "⏰ Alarm set for <b>" + txt + "</b>", voice ? "Alarm set for " + txt : null);
    return true;
  }
  // timer
  if ((m = l.match(/\btimer\b.*?(\d+)\s*(h|hour|hours|m|min|mins|minute|minutes|s|sec|secs|second|seconds)\b/)) || (m = l.match(/(\d+)\s*(hour|hours|min|mins|minute|minutes|sec|secs|second|seconds)\s+timer/))){
    const n = +m[1], u = m[2][0]; const secs = u === "h" ? n * 3600 : u === "m" ? n * 60 : n;
    await hp("timer", { seconds: secs, label: "HUNTER" });
    phoneOut(t, "⏲ Timer set: " + n + " " + m[2], voice ? "Timer started." : null);
    return true;
  }
  // open app
  if ((m = l.match(/^(?:open|launch|start)\s+(.+?)(?:\s+app)?$/))){
    const label = await hp("openApp", { name: m[1] });
    phoneOut(t, "📲 Opened <b>" + esc(label) + "</b>");
    return true;
  }
  // location
  if (/\b(where am i|my location|current location|where i am)\b/.test(l)){
    const g = await hp("location");
    const url = "https://maps.google.com/?q=" + g.lat + "," + g.lon;
    phoneOut(t, `📍 ${esc(g.address || (g.lat.toFixed(5) + ", " + g.lon.toFixed(5)))}<div class="sub">±${Math.round(g.accuracy)} m</div><div class="inline"><button class="btn" data-pa="url" data-v="${esc(url)}">Open in Maps</button></div>`, voice ? "You are near " + (g.address || "your current location") : null);
    return true;
  }
  // notifications
  if (/\b(notifications|what did i miss)\b/.test(l)){
    let list;
    try { list = await hp("notifs", { limit: 15 }); }
    catch (e) { if (e.message === "notif_access"){ phoneOut(t, "Allow HUNTER to read notifications first: Tools → Phone → Read notifications → Open settings."); return true; } throw e; }
    phoneOut(t, list.length ? list.map(n => `<div class="it"><b>${esc(n.app)}</b> <span class="sub">${ago(n.time)}</span><div>${esc(n.title)}${n.text ? " — " + esc(n.text) : ""}</div></div>`).join("") : "No recent notifications.",
      voice ? (list.length ? list.length + " notifications. Latest from " + list[0].app + ": " + list[0].title : "Nothing new.") : null);
    return true;
  }
  // schedule
  if ((m = l.match(/\b(schedule|calendar|meetings|events|agenda)\b.*\b(today|tomorrow|this week)\b/)) || (m = l.match(/\b(today|tomorrow)'?s?\s+(schedule|meetings|events|agenda)\b/))){
    const which = /tomorrow/.test(l) ? "tomorrow" : /week/.test(l) ? "week" : "today";
    const d0 = new Date(); d0.setHours(0, 0, 0, 0); if (which === "tomorrow") d0.setDate(d0.getDate() + 1);
    const from = d0.getTime(), to = from + (which === "week" ? 7 : 1) * 86400000;
    const list = await hp("calList", { from, to });
    phoneOut(t, list.length ? list.map(e => `<div class="it">🗓 <b>${esc(e.title || "(no title)")}</b> <span class="sub">${e.allDay ? "all day" : fmtT(e.begin)}${e.where ? " · " + esc(e.where) : ""}</span></div>`).join("") : "Nothing on your calendar " + which + ".",
      voice ? (list.length ? list.length + " events. First: " + list[0].title : "Your calendar is free " + which + ".") : null);
    return true;
  }
  // add event (AI reads only the owner's own words to get the date)
  if (/^(add|create|schedule|book)\b.*\b(event|meeting|appointment|call with)\b/.test(l)){
    const out = await aiComplete("Now is " + new Date().toString() + ". Extract a calendar event. Reply ONLY JSON {\"title\":\"...\",\"start\":\"YYYY-MM-DDTHH:MM\",\"minutes\":60}. Request: " + t, "Reply with JSON only.");
    const j = JSON.parse(out.match(/\{[\s\S]*\}/)[0]); const start = new Date(j.start).getTime();
    if (isNaN(start)) throw new Error("Couldn't understand the date/time");
    const r = await hp("calAdd", { title: j.title, start, end: start + (j.minutes || 60) * 60000 });
    phoneOut(t, r === "added" ? "🗓 Added <b>" + esc(j.title) + "</b> · " + fmtT(start) + " (15-min reminder)" : "⚠️ " + esc(r), voice ? "Added " + j.title : null);
    return true;
  }
  // files
  if ((m = l.match(/^(?:find|search|show)\s+(?:my\s+)?(?:file|files|photo|photos|document|documents|pdf|pdfs)\s+(?:named\s+|called\s+)?(.+)$/))){
    const list = await hp("files", { q: m[1], limit: 15 });
    phoneOut(t, list.length ? list.map(f => `<div class="it">📄 <b>${esc(f.name)}</b> <span class="sub">${Math.round(f.size / 1024)} KB · ${ago(f.date)}</span> <button class="btn" data-pa="file" data-v="${esc(f.uri)}" data-m="${esc(f.mime || "*/*")}">Open</button></div>`).join("") : "No files found.");
    return true;
  }
  return false;
}
