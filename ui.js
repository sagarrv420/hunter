/* HUNTER v0.5 UI: Pulse orb, light/dark theme, home screen, suggestions, haptics. Loaded last. */
"use strict";

/* ---------- restyle tool panels (overrides styles injected by tools.js / phone.js) ---------- */
document.head.insertAdjacentHTML("beforeend", `<style>
.tgrid{gap:10px}
.tile{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:14px}
.tile i{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:var(--soft);font-size:20px}
.tile b{font:700 15px var(--head);margin:10px 0 3px}
.chipb{background:var(--panel2);border:1px solid var(--line);border-radius:18px;padding:7px 13px;font-size:13.5px;color:var(--text)}
.chipb.on{background:var(--brand);color:var(--brand-ink);border-color:var(--brand)}
.back{color:var(--brand);font-weight:700}
:root[data-theme="dark"] .back{color:var(--sage)}
.panel h2{font:700 21px var(--head)}
.otp{font-family:var(--head);color:var(--brand)}
.attbar{background:var(--panel)}
textarea.box{background:var(--bg);color:var(--text);border-color:var(--line)}
</style>`);

/* ---------- light / dark theme ---------- */
const mq = matchMedia("(prefers-color-scheme: dark)");
function applyTheme(){
  const t = S.theme || "system";
  const dark = t === "dark" || (t === "system" && mq.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]').content = dark ? "#0F100C" : "#F3F4EE";
  if (typeof NATIVE !== "undefined" && NATIVE) hp("bars", { color: dark ? "#0F100C" : "#F3F4EE", light: !dark }).catch(() => {});
}
mq.addEventListener && mq.addEventListener("change", applyTheme);
applyTheme();
document.getElementById("themeBtn").onclick = () => {
  S.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; saveS(); applyTheme();
  toast(S.theme === "dark" ? "Dark mode" : "Light mode");
  const sg = document.getElementById("themeSeg"); if (sg) paintSeg();
};
// Appearance card at the top of Settings
const setView = document.getElementById("setView");
setView.insertAdjacentHTML("afterbegin", `<div class="card" style="margin-bottom:10px"><h3>Appearance</h3><div class="seg" id="themeSeg">
  <button data-t="system">Auto</button><button data-t="light">Light</button><button data-t="dark">Dark</button></div>
  <div class="hint">Auto follows your phone's setting.</div></div>`);
function paintSeg(){ document.querySelectorAll("#themeSeg button").forEach(b => b.classList.toggle("on", (S.theme || "system") === b.dataset.t)); }
document.querySelectorAll("#themeSeg button").forEach(b => b.onclick = () => { S.theme = b.dataset.t; saveS(); applyTheme(); paintSeg(); });
paintSeg();

/* ---------- haptics on every tap ---------- */
document.addEventListener("click", e => { if (e.target.closest("button, .qa, .tile, a.btn")) try { navigator.vibrate && navigator.vibrate(8); } catch {} }, true);

/* ---------- header gear + centre mic ---------- */
const navBtn = v => document.querySelector('nav button[data-v="' + v + '"]');
document.getElementById("dSettings").onclick = () => { navBtn("setView").click(); };
document.getElementById("fab").onclick = () => {
  navBtn("voiceView").click();
  document.querySelectorAll("nav button").forEach(b => b.classList.remove("active"));
  if (!voiceOn) document.getElementById("orb").click();
};

/* ---------- Pulse orb (signature element) ---------- */
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
window.__scope = "idle";
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const LOGO_PATHS = { h: new Path2D("M24 58 V22 M24 41 C34 29 48 53 60 41 M60 58 V26") };
function drawScope(cv, t, showLabel){
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
  if (cv.width !== Math.round(w * dpr)){ cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const x = cv.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 4;
  const st = window.__scope || "idle"; const T = reduceMotion ? 0 : t;
  const brand = css("--brand"), sage = css("--sage"), soft = css("--soft"), amber = css("--amber"), panel = css("--panel"), line = css("--line");
  // outer soft halo rings (breathing)
  const breathe = 1 + Math.sin(T / 900) * .025;
  x.fillStyle = soft; x.beginPath(); x.arc(cx, cy, R * breathe, 0, 7); x.fill();
  if (st === "listening"){
    for (let k = 0; k < 3; k++){
      const p = ((T / 1400) + k / 3) % 1;
      x.strokeStyle = sage; x.globalAlpha = 1 - p; x.lineWidth = 3;
      x.beginPath(); x.arc(cx, cy, R * (.55 + p * .45), 0, 7); x.stroke();
    }
    x.globalAlpha = 1;
  }
  // core disc
  const coreR = R * .58 * (st === "listening" ? 1 + Math.sin(T / 160) * .03 : 1);
  x.fillStyle = panel; x.strokeStyle = line; x.lineWidth = 1.5;
  x.beginPath(); x.arc(cx, cy, coreR, 0, 7); x.fill(); x.stroke();
  if (st === "thinking"){
    const a = T / 300; x.strokeStyle = amber; x.lineWidth = 5; x.lineCap = "round";
    x.beginPath(); x.arc(cx, cy, coreR + 10, a, a + 1.6); x.stroke();
    x.beginPath(); x.arc(cx, cy, coreR + 10, a + Math.PI, a + Math.PI + .9); x.stroke();
  }
  if (st === "speaking"){
    x.strokeStyle = brand; x.lineWidth = 3; x.beginPath();
    for (let d = 0; d <= 360; d += 3){
      const ang = d * Math.PI / 180, amp = (Math.sin(d * .19 + T / 80) * Math.sin(d * .05 + T / 260)) * R * .09;
      const rr = coreR + 12 + amp, px = cx + Math.cos(ang) * rr, py = cy + Math.sin(ang) * rr;
      d ? x.lineTo(px, py) : x.moveTo(px, py);
    }
    x.closePath(); x.stroke();
  }
  // logo trail H in the centre (draws itself on load, then idles)
  const s = coreR / 46; x.save(); x.translate(cx - 42 * s, cy - 40 * s); x.scale(s, s);
  x.strokeStyle = st === "thinking" ? amber : brand; x.lineWidth = 7; x.lineCap = "round"; x.lineJoin = "round";
  const prog = reduceMotion ? 1 : Math.min(1, (t - (window.__orbStart || (window.__orbStart = t))) / 1200);
  x.setLineDash([140 * prog, 400]); x.stroke(LOGO_PATHS.h); x.setLineDash([]);
  x.fillStyle = panel; x.lineWidth = 3; x.beginPath(); x.arc(24, 58, 4.5, 0, 7); x.fill(); x.stroke();
  x.fillStyle = st === "idle" ? css("--text") : (st === "listening" ? sage : st === "speaking" ? brand : amber);
  const bob = st === "idle" ? Math.sin(T / 600) * 1.5 : 0;
  if (prog >= 1){ x.beginPath(); x.arc(60, 17 + bob, 5.5, 0, 7); x.fill(); }
  x.restore();
  // brains online: small dots around the bottom
  const brains = [["Laptop", (PROV.anythingllm.ready() || PROV.ollama.ready()), laptopOnline === true], ["Groq", PROV.groq.ready(), true], ["Gemini", PROV.gemini.ready(), true]].filter(b => b[1]);
  brains.forEach((b, i) => {
    const ang = Math.PI / 2 + (i - (brains.length - 1) / 2) * .38, bx = cx + Math.cos(ang) * R * .8, by = cy + Math.sin(ang) * R * .8;
    x.fillStyle = b[2] ? css("--ok") : css("--muted"); x.beginPath(); x.arc(bx, by, 4, 0, 7); x.fill();
  });
}
function scopeLoop(t){
  const vis = id => { const v = document.getElementById(id); return v && v.classList.contains("active"); };
  if (vis("voiceView")) drawScope(document.getElementById("orbCanvas"), t, true);
  if (vis("homeView")){ const c = document.getElementById("homeCanvas"); if (c) drawScope(c, t, true); }
  requestAnimationFrame(scopeLoop);
}
requestAnimationFrame(scopeLoop);

/* ---------- home ---------- */
const ICON = {
  otp: '<path d="M7 11V7a5 5 0 0 1 10 0v4"/><rect x="4" y="11" width="16" height="10" rx="2"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>',
  bell: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  excel: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 8l8 8M16 8l-8 8"/>',
  battery: '<rect x="2" y="7" width="18" height="10" rx="2"/><path d="M22 11v2"/><path d="M6 10v4M10 10v4"/>',
  note: '<path d="M4 4h12l4 4v12H4z"/><path d="M8 12h8M8 16h5"/>',
  torch: '<path d="M8 2h8l-1 6H9z"/><path d="M9 8h6v6l-1 8h-4l-1-8z"/>',
  sms: '<path d="M4 4h16v12H8l-4 4z"/>'
};
const svg = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' + d + "</svg>";
let homeBattery = null;
function greeting(){
  const h = new Date().getHours();
  const part = h < 5 ? "Working late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  const away = Date.now() - LS.get("hunter.lastActive", 0) > 15 * 60 * 1000;
  return part + ", " + (away ? "Hunter" : "H");
}
function goChat(cmd){
  navBtn("chatView").click();
  if (cmd){ const i = document.getElementById("input"); i.value = cmd; i.focus(); }
}
async function runCmd(cmd){ navBtn("chatView").click(); if (!(window.hunterIntercept && await window.hunterIntercept(cmd))) ask(cmd); }
/* ---------- Home v2: compact greeting, problem-only status, log-or-ask bar, nudges, "Your day", your own tiles, recent spends ---------- */
ICON.expense = '<path d="M12 5v14M5 12h14"/>';
ICON.scan = '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 9h8M8 12h8M8 15h5"/>';
ICON.spends = '<path d="M3 3v18h18"/><path d="M7 14l4-4 3 3 5-6"/>';
ICON.photo = '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3"/>';
const tools = name => () => { navBtn("toolsView").click(); openPanel(name); };
const TILES = {
  expense: ["expense", "Add expense", () => window.HunterExpenses && HunterExpenses.add()],
  scan: ["scan", "Scan receipt", () => window.HunterExpenses && HunterExpenses.scan(), true],
  otp: ["otp", "Latest OTP", () => runCmd("show my otp"), true],
  sms: ["sms", "Last SMS", () => runCmd("show last 3 sms"), true],
  torch: ["torch", "Torch", () => runCmd(document.body.dataset.torch === "on" ? (document.body.dataset.torch = "off", "torch off") : (document.body.dataset.torch = "on", "torch on")), true],
  photos: ["photo", "Photos", tools("photos"), true],
  remind: ["bell", "Remind me", () => goChat("remind me to ")],
  image: ["image", "Create image", tools("image")],
  chat: ["chat", "New chat", () => goChat("")],
  spends: ["spends", "Spends", tools("spend")],
  excel: ["excel", "Excel macro", () => { S.workMode = "vba"; saveS(); goChat(""); }],
  notes: ["note", "Notes", tools("memory")],
  dash: ["battery", "Dashboard", () => navBtn("dashView").click()]
};
const DEFAULT_TILES = { native: ["expense", "scan", "otp", "remind", "image", "torch"], web: ["expense", "chat", "remind", "image", "notes", "dash"] };
function myTiles(native){
  const avail = k => TILES[k] && (native || !TILES[k][3]);
  const saved = (S.homeTiles || []).filter(avail);
  return (saved.length ? saved : DEFAULT_TILES[native ? "native" : "web"]).slice(0, 6);
}
function ring(pct){
  const p = Math.max(0, Math.min(1, pct)), c = 2 * Math.PI * 17, col = pct >= 1 ? "var(--bad)" : pct >= .8 ? "var(--warn)" : "var(--ok)";
  return `<svg viewBox="0 0 40 40" width="46" height="46" role="img" aria-label="${Math.round(pct * 100)}% of budget used"><circle cx="20" cy="20" r="17" fill="none" stroke="var(--panel2)" stroke-width="5"/>
    <circle cx="20" cy="20" r="17" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(p * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 20 20)"/>
    <text x="20" y="24" text-anchor="middle" font-size="11" font-weight="700" fill="var(--text)">${Math.round(pct * 100)}%</text></svg>`;
}
function homeNudges(x, native){
  const h = new Date().getHours(), out = [];
  if (x && h >= 18 && !x.loggedToday) out.push(["🌙", "Nothing logged today. Add today's spends?", "Add expense", () => HunterExpenses.add()]);
  if (x && x.dupsToReview) out.push(["⚠️", `${x.dupsToReview} expense${x.dupsToReview > 1 ? "s" : ""} may be saved twice`, "Fix", () => HunterExpenses.open("dups")]);
  if (x && x.suggestionsToReview) out.push(["📩", `${x.suggestionsToReview} spend${x.suggestionsToReview > 1 ? "s" : ""} from Gmail/SMS to review`, "Review", () => HunterExpenses.open("suggest")]);
  if (x && x.recurringToReview) out.push(["🔁", `${x.recurringToReview} possible monthly payment${x.recurringToReview > 1 ? "s" : ""} need your OK`, "Review", () => HunterExpenses.open("recurring")]);
  if (x && h < 12 && x.bills.some(b => b.today)) out.push(["🧾", "A bill is due today", "See", () => HunterExpenses.open("recurring")]);
  return out.slice(0, 2);
}
function homeProblems(native){
  const cloud = ["groq", "gemini", "openrouter"].some(p => PROV[p].ready()), lap = PROV.anythingllm.ready() || PROV.ollama.ready(), out = [];
  if (!cloud && !lap) out.push(["bad", "No AI connected · tap to set up", () => navBtn("setView").click()]);
  if (lap && laptopOnline === false) out.push(["warn", "Laptop offline" + (cloud ? " · using cloud" : ""), () => { paintStatus && paintStatus(); toast("Checking the laptop…"); }]);
  if (homeBattery && homeBattery.percent <= 20 && !homeBattery.charging) out.push(["warn", `Battery ${homeBattery.percent}%`, null]);
  return out;
}
function updBanner(){
  const u = window.hunterUpdate; if (!u) return "";
  const line = u.error ? `Download failed (${esc(u.error)}). Tap to try again.`
    : !u.ready ? (u.pct >= 0 ? `Downloading… ${u.pct}%` : "Downloading in the background…")
    : !u.canInstall ? "Downloaded. Tap once to allow HUNTER to install its updates."
    : S.autoUpdate === false ? "Downloaded and checked. Tap to install now."
    : `Downloaded and checked. Installs when you leave HUNTER${u.silent ? "" : " (one tap to confirm)"}, or tap to install now.`;
  return `<button class="card" id="updBanner" style="width:100%;text-align:left;color:var(--text);border-color:var(--brand);display:flex;gap:12px;align-items:center;margin-top:12px">
    <span style="font-size:22px" aria-hidden="true">⬆️</span><span style="flex:1"><b>Update: build ${u.build}</b> <span class="sub">(you have ${u.mine})</span><br><span class="sub">${line}</span></span></button>`;
}
function renderHome(){
  const H = document.getElementById("homeView");
  const native = typeof NATIVE !== "undefined" && NATIVE;
  const x = window.HunterExpenses && HunterExpenses.daySummary ? HunterExpenses.daySummary() : null;
  const end = new Date(); end.setHours(23, 59, 59, 999);
  const open = tasks.filter(t => !t.done).sort((a, b) => (a.due || 9e15) - (b.due || 9e15));
  const todayN = open.filter(t => t.due && t.due <= end.getTime()).length;
  const tiles = myTiles(native), probs = homeProblems(native), nudges = homeNudges(x, native);
  const h = new Date().getHours(), part = h < 12 ? "morning" : h < 17 ? "day" : "evening";
  const fmt = d => { const t = new Date(d), day0 = new Date(); day0.setHours(0, 0, 0, 0);
    const diff = Math.floor((new Date(t).setHours(0, 0, 0, 0) - day0) / 864e5), time = t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    return diff < 0 ? "Overdue" : diff === 0 ? "Today " + time : diff === 1 ? "Tomorrow " + time : t.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" }); };
  const max7 = x ? Math.max(1, ...x.week7.map(d => d.amount)) : 1;
  H.innerHTML = `
    <div class="h2-top">
      <div><div class="greet h2-greet">${greeting()}</div><div class="sub">${new Date().toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}</div></div>
      <button class="h2-orb" id="homeScope" aria-label="Talk to HUNTER"><canvas id="homeCanvas"></canvas></button>
    </div>
    ${probs.length ? `<div class="status h2-probs">${probs.map(([c, t], i) => `<button data-prob="${i}"><i class="dot ${c}"></i>${esc(t)}</button>`).join("")}</div>` : ""}
    ${updBanner()}
    <form class="h2-ask" id="homeAsk"><label for="homeAskIn" class="vh">Log an expense or ask HUNTER</label>
      <input id="homeAskIn" autocomplete="off" placeholder="“lunch 220” or ask anything…" enterkeyhint="send">
      <button type="button" class="h2-mic" id="homeMic" aria-label="Speak">${svg('<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/>')}</button></form>
    <div class="section-title" style="margin-top:16px;display:flex;justify-content:space-between;align-items:center">Quick actions <button class="chipb" id="editTiles">Edit</button></div>
    <div class="qgrid">${tiles.map(k => `<button class="qa" data-tile="${k}"><span class="ic">${svg(ICON[TILES[k][0]])}</span>${TILES[k][1]}</button>`).join("")}</div>
    ${native ? appsSection() : ""}
    ${nudges.map(([i, t, b], k) => `<div class="h2-nudge"><span aria-hidden="true">${i}</span><span style="flex:1">${esc(t)}</span><button class="chipb" data-nudge="${k}">${esc(b)}</button></div>`).join("")}
    <div class="section-title">Your ${part}</div>
    <div class="card h2-day">
      ${x ? `<button class="h2-money" id="dayMoney" aria-label="Open Expenses">
          <span class="h2-fig"><span class="k">This month</span><b>${x.inr(x.month)}</b></span>
          ${x.budget ? `<span class="h2-fig h2-ring">${ring(x.budget.pct)}<span class="k">${x.budget.left >= 0 ? x.inrShort(x.budget.left) + " left" : x.inrShort(-x.budget.left) + " over"}</span></span>` : ""}
        </button>` : ""}
      <div class="h2-tasks">
        <div class="h2-sub">${todayN ? `${todayN} task${todayN > 1 ? "s" : ""} due today` : open.length ? "Coming up" : "No tasks"}</div>
        ${open.slice(0, 3).map(t => `<label class="h2-task"><input type="checkbox" data-hdone="${esc(t.id)}"><span>${esc(t.text)}</span>${t.due ? `<span class="when">${fmt(t.due)}</span>` : ""}</label>`).join("")
          || '<div class="sub">Say "remind me to…" to add one.</div>'}
        ${open.length > 3 ? `<button class="chipb" data-goto="tasks">+${open.length - 3} more</button>` : ""}
      </div>
      ${x && x.bills.length ? `<div class="h2-tasks">${x.bills.map(b => `<div class="h2-bill"><span aria-hidden="true">🔁</span><span style="flex:1">${esc(b.description)} · due ${b.today ? "today" : "tomorrow"}</span><b>${x.inr(b.amount)}</b></div>`).join("")}</div>` : ""}
    </div>
    ${x && x.monthRecent.length ? `<div class="section-title" style="display:flex;justify-content:space-between;align-items:center">This month's spends <button class="chipb" id="allSpends">All ${x.monthCount}</button></div>
      <div class="card">${x.monthRecent.map(r => `<button class="h2-rec" data-rec="${esc(r.id)}"><span aria-hidden="true">${r.icon}</span><span style="flex:1">${esc(r.description)}<br><small>${x.fmtDay(r.at)} ${x.fmtTime(r.at)}</small></span><b>${x.inr(r.amount)}</b></button>`).join("")}</div>` : ""}`;
  const $h = s => H.querySelector(s);
  $h("#homeScope").onclick = $h("#homeMic").onclick = () => document.getElementById("fab").click();
  $h("#homeAsk").onsubmit = ev => { ev.preventDefault(); const t = $h("#homeAskIn").value.trim(); if (t) runCmd(t); };
  H.querySelectorAll("[data-prob]").forEach(b => { const f = probs[+b.dataset.prob][2]; if (f) b.onclick = f; else b.disabled = true; });
  H.querySelectorAll("[data-nudge]").forEach(b => b.onclick = () => nudges[+b.dataset.nudge][3]());
  H.querySelectorAll("[data-tile]").forEach(b => b.onclick = () => TILES[b.dataset.tile][2]());
  H.querySelectorAll("[data-hdone]").forEach(c => c.onchange = () => { const t = tasks.find(y => y.id === c.dataset.hdone); if (t){ t.done = true; saveTasks(); toast("Done: " + t.text); setTimeout(renderHome, 400); } });
  H.querySelectorAll("[data-rec]").forEach(b => b.onclick = () => HunterExpenses.openExpense(b.dataset.rec));
  H.querySelectorAll("[data-goto]").forEach(b => b.onclick = tools("tasks"));
  const dm = $h("#dayMoney"); if (dm) dm.onclick = () => HunterExpenses.open("home");
  const as = $h("#allSpends"); if (as) as.onclick = () => HunterExpenses.open("ledger");
  $h("#editTiles").onclick = () => editTiles(native);
  if (native) bindApps(H);
  const ub = $h("#updBanner"); if (ub) ub.onclick = () => { const u = window.hunterUpdate;
    if (u.error){ u.error = ""; window.hunterCheckUpdate && window.hunterCheckUpdate(false); return; }
    if (u.ready) window.hunterInstallUpdate(); else toast("Still downloading…"); };
  if (native && !homeBattery) hp("battery").then(b => { homeBattery = b; if (document.getElementById("homeView").classList.contains("active")) renderHome(); }).catch(() => {});
}
/* ---------- Your apps: open your phone's apps in one tap, with their real icons ---------- */
const MAX_APPS = 12;
let appEdit = false, iconsFresh = false;
const ICONS = LS.get("hunter.appIcons", {});
const saveIcons = () => { const keep = {}; (S.myApps || []).forEach(a => { if (ICONS[a.pkg]) keep[a.pkg] = ICONS[a.pkg]; }); LS.set("hunter.appIcons", keep); };
const iconHtml = a => ICONS[a.pkg] ? `<img src="${ICONS[a.pkg]}" alt="" data-icon="${esc(a.pkg)}">` : `<span class="ph" data-icon="${esc(a.pkg)}">${esc((a.label || "?").trim().charAt(0).toUpperCase())}</span>`;
async function loadIcon(pkg, force){
  if (ICONS[pkg] && !force) return ICONS[pkg];
  try { const u = await hp("appIcon", { pkg, size: 96 }); if (/^data:image\/png;base64,/.test(u)){ ICONS[pkg] = u; return u; } } catch (e) {}
  return null;
}
function paintIcon(root, pkg){
  root.querySelectorAll(`[data-icon="${CSS.escape(pkg)}"]`).forEach(el => {
    if (!ICONS[pkg]) return;
    if (el.tagName === "IMG"){ el.src = ICONS[pkg]; return; }
    const img = document.createElement("img"); img.src = ICONS[pkg]; img.alt = ""; img.dataset.icon = pkg; el.replaceWith(img);
  });
}
function appsSection(){
  const list = S.myApps || [];
  return `<div class="section-title" style="margin-top:16px;display:flex;justify-content:space-between;align-items:center">Your apps ${list.length ? `<button class="chipb" id="appEdit">${appEdit ? "Done" : "Edit"}</button>` : ""}</div>
    <div class="apgrid">${list.map((a, i) => `<button class="ap" data-app="${i}" aria-label="${appEdit ? "Remove or move " : "Open "}${esc(a.label)}">${iconHtml(a)}<span class="nm">${esc(a.label)}</span>
      ${appEdit ? `<span class="x" data-rm="${i}" aria-hidden="true">✕</span><span class="mv"><b data-mv="${i}:-1" aria-hidden="true">‹</b><b data-mv="${i}:1" aria-hidden="true">›</b></span>` : ""}</button>`).join("")}
      ${list.length < MAX_APPS && !appEdit ? `<button class="ap add" id="appAdd" aria-label="Add apps"><span class="ph">+</span><span class="nm">Add app</span></button>` : ""}</div>`;
}
function bindApps(H){
  const list = S.myApps || [];
  const ed = H.querySelector("#appEdit"); if (ed) ed.onclick = () => { appEdit = !appEdit; renderHome(); };
  const add = H.querySelector("#appAdd"); if (add) add.onclick = pickApps;
  H.querySelectorAll("[data-app]").forEach(b => {
    let t = null, long = false;
    b.onpointerdown = () => { long = false; t = setTimeout(() => { long = true; if (!appEdit){ appEdit = true; renderHome(); } }, 550); };
    b.onpointerup = b.onpointerleave = b.onpointercancel = () => clearTimeout(t);
    b.oncontextmenu = ev => ev.preventDefault();
    b.onclick = ev => {
      if (long) return;
      const rm = ev.target.closest("[data-rm]"), mv = ev.target.closest("[data-mv]");
      if (rm){ S.myApps.splice(+rm.dataset.rm, 1); saveS(); saveIcons(); if (!S.myApps.length) appEdit = false; renderHome(); return; }
      if (mv){ const [i, d] = mv.dataset.mv.split(":").map(Number), j = i + d; if (j < 0 || j >= S.myApps.length) return;
        [S.myApps[i], S.myApps[j]] = [S.myApps[j], S.myApps[i]]; saveS(); renderHome(); return; }
      if (appEdit) return;
      const a = list[+b.dataset.app];
      hp("launch", { pkg: a.pkg }).catch(e => toast(e.message === "app_not_found" ? a.label + " isn't installed any more. Long-press to remove it." : "Couldn't open " + a.label));
    };
  });
  /* fetch missing icons; refresh all once per session so updated app icons show up */
  (async () => {
    let changed = false;
    for (const a of list){ const had = ICONS[a.pkg]; const u = await loadIcon(a.pkg, !iconsFresh); if (u && u !== had){ changed = true; paintIcon(H, a.pkg); } }
    iconsFresh = true; if (changed) saveIcons();
  })();
}
async function pickApps(){
  const d = document.createElement("div"); d.className = "xp-sheet"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Add apps");
  d.innerHTML = `<div><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">Add apps</h3><button class="chipb" data-x aria-label="Close">✕</button></div><div class="sub" style="margin-top:10px">Loading your apps…</div></div>`;
  d.onclick = ev => { if (ev.target === d) d.remove(); }; d.querySelector("[data-x]").onclick = () => d.remove();
  document.body.appendChild(d);
  let all; try { all = await hp("apps"); } catch (e) { d.querySelector(".sub").textContent = "Couldn't read your apps: " + e.message; return; }
  let pick = (S.myApps || []).map(a => a.pkg);
  d.firstElementChild.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">Add apps</h3><span class="sub" id="apN"></span></div>
    <input id="apQ" placeholder="Search apps" autocomplete="off" style="margin-top:10px">
    <div class="ap-list" id="apL">${all.map(a => `<button class="ap-row" data-p="${esc(a.pkg)}">${iconHtml(a)}<span>${esc(a.label)}</span><span class="ck" aria-hidden="true"></span></button>`).join("")}</div>
    <div class="inline" style="margin-top:12px"><button class="btn primary" data-save>Done</button><button class="btn" data-x>Cancel</button></div>`;
  const L = d.querySelector("#apL"), N = d.querySelector("#apN");
  const mark = () => { N.textContent = pick.length + " of " + MAX_APPS + " chosen";
    L.querySelectorAll("[data-p]").forEach(b => { const on = pick.includes(b.dataset.p), c = b.querySelector(".ck"); c.classList.toggle("on", on); c.textContent = on ? "✓" : ""; b.setAttribute("aria-pressed", on); }); };
  mark();
  d.querySelector("#apQ").oninput = ev => { const q = ev.target.value.trim().toLowerCase(); L.querySelectorAll("[data-p]").forEach(b => b.style.display = !q || b.textContent.toLowerCase().includes(q) ? "" : "none"); };
  L.querySelectorAll("[data-p]").forEach(b => b.onclick = () => { const p = b.dataset.p;
    if (pick.includes(p)) pick = pick.filter(x => x !== p); else { if (pick.length >= MAX_APPS) return toast(MAX_APPS + " chosen. Untick one first."); pick.push(p); } mark(); });
  d.querySelectorAll("[data-x]").forEach(b => b.onclick = () => d.remove());
  d.querySelector("[data-save]").onclick = () => {
    const byPkg = Object.fromEntries(all.map(a => [a.pkg, a]));
    S.myApps = pick.filter(p => byPkg[p]).map(p => ({ pkg: p, label: byPkg[p].label })); saveS(); saveIcons();
    d.remove(); appEdit = false; renderHome(); toast(S.myApps.length ? "Your apps saved" : "Apps cleared");
  };
  /* real icons fill in as they load */
  for (const a of all){ if (!d.isConnected) break; if (!ICONS[a.pkg] && await loadIcon(a.pkg)) paintIcon(L, a.pkg); }
}

function editTiles(native){
  const keys = Object.keys(TILES).filter(k => native || !TILES[k][3]);
  let pick = myTiles(native).slice();
  const d = document.createElement("div"); d.className = "xp-sheet"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Choose quick actions");
  const draw = () => {
    d.innerHTML = `<div><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">Quick actions</h3><button class="chipb" data-x aria-label="Close">✕</button></div>
      <div class="sub" style="margin:6px 0 10px">Pick up to 6, in the order you tap them. ${pick.length}/6 chosen.</div>
      <div class="xp-chips">${keys.map(k => `<button class="chipb ${pick.includes(k) ? "on" : ""}" data-k="${k}">${pick.includes(k) ? pick.indexOf(k) + 1 + ". " : ""}${TILES[k][1]}</button>`).join("")}</div>
      <div class="inline" style="margin-top:14px"><button class="btn primary" data-save>Save</button><button class="btn" data-reset>Reset</button></div></div>`;
    d.querySelector("[data-x]").onclick = () => d.remove();
    d.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { const k = b.dataset.k; if (!pick.includes(k) && pick.length >= 6) return toast("6 chosen. Tap one to remove it first."); pick = pick.includes(k) ? pick.filter(y => y !== k) : pick.concat(k); draw(); });
    d.querySelector("[data-save]").onclick = () => { if (!pick.length) return toast("Pick at least one"); S.homeTiles = pick; saveS(); d.remove(); renderHome(); toast("Quick actions saved"); };
    d.querySelector("[data-reset]").onclick = () => { S.homeTiles = []; saveS(); d.remove(); renderHome(); };
  };
  draw(); d.onclick = ev => { if (ev.target === d) d.remove(); }; document.body.appendChild(d);
}
navBtn("homeView").addEventListener("click", () => { homeBattery = null; renderHome(); });
let lastLap = laptopOnline;
const _paint = paintStatus; paintStatus = function(){ _paint(); if (laptopOnline !== lastLap){ lastLap = laptopOnline; if (document.getElementById("homeView").classList.contains("active")) renderHome(); } };
renderHome();

/* ---------- chat suggestions ---------- */
function renderSuggest(){
  const native = typeof NATIVE !== "undefined" && NATIVE;
  const list = (native ? ["Show my OTP", "Battery", "Missed calls"] : []).concat(["Plan my day", "Write a VBA macro to…", "Explain this simply:", "Remind me to…"]);
  const box = document.getElementById("suggest");
  box.innerHTML = list.map(s => `<button>${esc(s)}</button>`).join("");
  box.querySelectorAll("button").forEach(b => b.onclick = async () => {
    const t = b.textContent;
    if (/[…:]$/.test(t)){ const i = document.getElementById("input"); i.value = t.replace(/…$/, " ").replace(/:$/, ": "); i.focus(); return; }
    if (!(window.hunterIntercept && await window.hunterIntercept(t))) ask(t);
  });
}
renderSuggest();

/* HUNTER Cloud card on the Dashboard: status light and what works right now (Hunter, 2026-12-26) */
(function(){
  const $id = i => document.getElementById(i), list = $id("nList"); if (!list) return;
  const base = () => String((S.n8n && S.n8n.url) || "").replace(/\/+$/, "").replace(/\/webhook$/, "");
  const show = (dot, title, sub) => { $id("nDot").className = "dot " + dot; $id("nState").textContent = title; $id("nSub").textContent = sub; };
  const get = async (path, key) => {
    const res = await fetch(base() + path, { signal: AbortSignal.timeout(12000), headers: key ? { "X-Hunter-Key": key } : {} });
    if (res.status === 403) throw new Error("key");
    if (!res.ok) throw new Error("down");
    return res.json();
  };
  function rows(s){
    const tg = s.telegram && s.paired;
    list.replaceChildren(...[
      ["Chat, tasks and notes", s.groq || s.gemini, s.groq && s.gemini ? "Working, with a backup AI ready" : s.groq || s.gemini ? "Working, but without a backup AI" : "No AI key works"],
      ["Telegram", tg, tg ? "Connected" + (s.bot ? " to @" + s.bot : "") : s.telegram ? "Not connected to you yet" : "The bot token does not work"],
      ["Reminders", tg, tg ? "Sent on Telegram, checked every 5 minutes" : "Need Telegram"],
      ["Pictures on Telegram", tg && s.images, tg && s.images ? "Send /img and what to draw" : "Not available"]
    ].map(([name, ok, text]) => {
      const p = document.createElement("div"), n = document.createElement("div"), b = document.createElement("b"), t = document.createElement("div"), d = document.createElement("span");
      p.className = "p"; n.className = "n"; t.className = "sub"; d.className = "dot " + (ok ? "ok" : "bad");
      b.textContent = name; t.textContent = text; n.append(b, t); p.append(d, n); return p;
    }));
  }
  let run = 0;
  async function check(){
    const me = ++run, late = () => me !== run;
    if (!base()){ list.replaceChildren(); return show("", "Not set up", "Add the address and key in Settings → HUNTER Cloud"); }
    show("", "Checking…", "");
    try {
      const s = S.n8n.key ? await get("/status", S.n8n.key) : (await get("/webhook/hunter-ping"), null);
      if (late()) return;
      if (!s){ list.replaceChildren(); return show("bad", "Key missing", "Add your HUNTER key in Settings → HUNTER Cloud"); }
      rows(s);
      const all = s.groq && s.gemini && s.telegram && s.paired && s.images;
      show(s.groq || s.gemini ? "ok" : "bad", "HUNTER Cloud is running", all ? "Everything is working" : "Something below needs attention");
    } catch (e) {
      if (late()) return;
      list.replaceChildren();
      if (e.message === "key") show("bad", "Wrong key", "The key in Settings does not match HUNTER Cloud");
      else show("bad", "HUNTER Cloud is not reachable", "Check your internet and the address in Settings");
    }
  }
  $id("nCheck").onclick = check;
  // Checks each time the Dashboard opens, not on every app start
  new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) check(); }).observe($id("dashView"));
})();
