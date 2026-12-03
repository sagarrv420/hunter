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
document.getElementById("gearBtn").onclick = () => { navBtn("setView").click(); };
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
/* "Your day": tasks due today, yesterday's spend, budget left, bills due (from Expenses) */
function dayCard(due){
  const x = window.HunterExpenses && HunterExpenses.daySummary && HunterExpenses.daySummary();
  if (!x) return "";
  const end = new Date(); end.setHours(23, 59, 59, 999);
  const todayTasks = tasks.filter(t => !t.done && t.due && t.due <= end.getTime()).length;
  const h = new Date().getHours(), title = h < 12 ? "Your morning" : h < 17 ? "Your day" : "Your evening";
  const rows = [
    ["✅", todayTasks ? `${todayTasks} task${todayTasks > 1 ? "s" : ""} due today` : "No tasks due today"],
    ["💸", `Yesterday ${x.inr(x.yesterday)} · today so far ${x.inr(x.today)}`],
    x.budget ? ["🎯", x.budget.left >= 0 ? `${x.inr(x.budget.left)} left in this month's budget (${Math.round(x.budget.pct * 100)}% used)` : `${x.inr(-x.budget.left)} over this month's budget`]
             : ["📅", `${x.inr(x.month)} spent this month`],
    ...x.bills.map(b => ["🔁", `${esc(b.description)} ${x.inr(b.amount)} due ${b.today ? "today" : "tomorrow"}`])
  ];
  return `<div class="section-title">${title}</div><button class="card" id="dayCard" style="width:100%;text-align:left;color:var(--text);display:flex;flex-direction:column;gap:7px">
    ${rows.map(([i, t]) => `<span style="display:flex;gap:10px;align-items:center"><span aria-hidden="true">${i}</span><span>${t}</span></span>`).join("")}</button>`;
}
function renderHome(){
  const H = document.getElementById("homeView");
  const brain = S.mode === "auto" ? "Auto" : PROV[S.mode].name;
  const ready = ["groq", "gemini", "openrouter"].filter(p => PROV[p].ready()).map(p => PROV[p].name);
  const native = typeof NATIVE !== "undefined" && NATIVE;
  const due = tasks.filter(t => !t.done).sort((a, b) => (a.due || 9e15) - (b.due || 9e15)).slice(0, 3);
  const lastA = [...chat].reverse().find(m => m.role === "assistant" && m.content);
  const actions = native
    ? [["otp", "Latest OTP", () => runCmd("show my otp")], ["sms", "Last SMS", () => runCmd("show last 3 sms")], ["image", "Create image", () => { navBtn("toolsView").click(); openPanel("image"); }],
       ["bell", "Remind me", () => goChat("remind me to ")], ["excel", "Excel macro", () => { S.workMode = "vba"; saveS(); goChat(""); }], ["torch", "Torch", () => runCmd(document.body.dataset.torch === "on" ? (document.body.dataset.torch = "off", "torch off") : (document.body.dataset.torch = "on", "torch on"))]]
    : [["chat", "New chat", () => goChat("")], ["image", "Create image", () => { navBtn("toolsView").click(); openPanel("image"); }], ["bell", "Remind me", () => goChat("remind me to ")],
       ["excel", "Excel macro", () => { S.workMode = "vba"; saveS(); goChat(""); }], ["note", "Notes", () => { navBtn("toolsView").click(); openPanel("memory"); }], ["battery", "Dashboard", () => navBtn("dashView").click()]];
  const fmt = d => { const x = new Date(d), today = new Date().toDateString() === x.toDateString();
    return (today ? "" : x.toLocaleDateString([], { day: "numeric", month: "short" }) + " ") + x.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); };
  H.innerHTML = `
    <div class="hero">
      <button id="homeScope" aria-label="Tap to talk"><canvas id="homeCanvas"></canvas></button>
      <div class="greet">${greeting()}</div>
      <div class="status">
        <span><i class="dot ${ready.length ? "ok" : "warn"}"></i>${esc(brain)}${ready.length ? " · " + esc(ready[0]) + " ready" : " · no cloud key"}</span>
        <span><i class="dot ${laptopOnline ? "ok" : laptopOnline === false ? "bad" : ""}"></i>Laptop ${laptopOnline ? "online" : laptopOnline === false ? "offline" : "not set"}</span>
        ${homeBattery ? `<span><i class="dot ${homeBattery.percent > 20 ? "ok" : "warn"}"></i>${homeBattery.percent}%${homeBattery.charging ? " charging" : ""}</span>` : ""}
      </div>
    </div>
    ${window.hunterUpdate ? `<button class="card" id="updBanner" style="width:100%;text-align:left;color:var(--text);border-color:var(--brand);display:flex;gap:12px;align-items:center;margin-bottom:12px">
      <span style="font-size:22px" aria-hidden="true">⬆️</span><span style="flex:1"><b>Update ready: build ${window.hunterUpdate.build}</b><br><span class="sub">You have build ${window.hunterUpdate.mine}. Tap to download, then install it over this app. Your data stays.</span></span></button>` : ""}
    <div class="qgrid">${actions.map(([ic, l], i) => `<button class="qa" data-qa="${i}"><span class="ic">${svg(ICON[ic])}</span>${l}</button>`).join("")}</div>
    ${dayCard(due)}
    <div class="section-title">Up next</div>
    <div class="card upnext">${due.length ? due.map(t => `<div class="it"><span class="when">${t.due ? fmt(t.due) : "Anytime"}</span><span>${esc(t.text)}</span></div>`).join("")
      : '<div class="sub">Nothing scheduled. Tap the mic and say "remind me to…"</div>'}</div>
    ${lastA ? `<div class="section-title">Last reply</div><button class="card" id="lastReply" style="width:100%;text-align:left;color:var(--text)"><div class="sub" style="margin-bottom:4px">${lastA.provider ? esc(PROV[lastA.provider].name) : "HUNTER"}</div>${esc(plain(lastA.content).slice(0, 140))}${plain(lastA.content).length > 140 ? "…" : ""}</button>` : ""}`;
  document.getElementById("homeScope").onclick = () => document.getElementById("fab").click();
  H.querySelectorAll("[data-qa]").forEach(b => b.onclick = () => actions[+b.dataset.qa][2]());
  const lr = document.getElementById("lastReply"); if (lr) lr.onclick = () => navBtn("chatView").click();
  const dc = document.getElementById("dayCard"); if (dc) dc.onclick = () => HunterExpenses.open("home");
  const ub = document.getElementById("updBanner"); if (ub) ub.onclick = () => hp("openUrl", { url: window.hunterUpdate.url }).catch(e => toast(e.message));
  if (native && !homeBattery) hp("battery").then(b => { homeBattery = b; if (document.getElementById("homeView").classList.contains("active")) renderHome(); }).catch(() => {});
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
