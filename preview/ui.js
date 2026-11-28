/* HUNTER v0.5 cockpit UI: radar scope, home screen, suggestions, haptics. Loaded last. */
"use strict";

/* ---------- restyle tool panels (overrides styles injected by tools.js / phone.js) ---------- */
document.head.insertAdjacentHTML("beforeend", `<style>
nav button{font-size:11px}
.tgrid{gap:10px}
.tile{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px;position:relative;overflow:hidden}
.tile i{display:grid;place-items:center;width:38px;height:38px;border-radius:10px;background:var(--panel2);font-size:20px}
.tile b{font:700 15px var(--hud);margin:10px 0 3px}
.chipb{background:var(--panel2);border:1px solid var(--line);border-radius:18px;padding:7px 13px;font-size:13px}
.chipb.on{background:var(--magenta);color:#2A0623;border-color:var(--magenta)}
.back{color:var(--cyan);font-family:var(--hud)}
.panel h2{font:700 20px var(--hud)}
.otp{font-family:var(--hud);color:var(--cyan)}
.attbar{background:var(--panel)}
</style>`);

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

/* ---------- radar scope (signature element) ---------- */
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
window.__scope = "idle";
const SCOPE = { idle: ["#3CCBFF", 9000], listening: ["#FF5BD8", 2200], thinking: ["#FFB238", 1100], speaking: ["#46E08A", 3000] };
function scopeBlips(){
  // each blip = a brain, at a fixed bearing; lit when usable
  const b = [];
  if (PROV.anythingllm.ready() || PROV.ollama.ready()) b.push({ deg: 40, r: .55, on: laptopOnline === true, name: "Laptop" });
  if (PROV.groq.ready()) b.push({ deg: 150, r: .72, on: true, name: "Groq" });
  if (PROV.gemini.ready()) b.push({ deg: 250, r: .62, on: true, name: "Gemini" });
  if (PROV.openrouter.ready()) b.push({ deg: 320, r: .8, on: true, name: "OpenRouter" });
  return b;
}
function drawScope(cv, t, showLabel){
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
  if (cv.width !== Math.round(w * dpr)){ cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const x = cv.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 2;
  const st = SCOPE[window.__scope] ? window.__scope : "idle"; const [col, period] = SCOPE[st];
  x.clearRect(0, 0, w, h);
  // face
  const g = x.createRadialGradient(cx, cy, R * .1, cx, cy, R); g.addColorStop(0, "#0F2A47"); g.addColorStop(1, "#071324");
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
  x.strokeStyle = "#23436B"; x.lineWidth = 1;
  [1, .66, .33].forEach(k => { x.beginPath(); x.arc(cx, cy, R * k, 0, 7); x.stroke(); });
  x.beginPath(); x.moveTo(cx - R, cy); x.lineTo(cx + R, cy); x.moveTo(cx, cy - R); x.lineTo(cx, cy + R); x.stroke();
  // compass ticks
  for (let d = 0; d < 360; d += 10){
    const a = (d - 90) * Math.PI / 180, long = d % 30 === 0;
    x.strokeStyle = long ? "#86A0C3" : "#2F5584"; x.lineWidth = long ? 1.5 : 1;
    x.beginPath(); x.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); x.lineTo(cx + Math.cos(a) * (R - (long ? 9 : 5)), cy + Math.sin(a) * (R - (long ? 9 : 5))); x.stroke();
  }
  x.fillStyle = "#86A0C3"; x.font = "700 " + Math.round(R * .09) + "px B612, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  [["N", 0], ["E", 90], ["S", 180], ["W", 270]].forEach(([l, d]) => { const a = (d - 90) * Math.PI / 180; x.fillText(l, cx + Math.cos(a) * (R - 20), cy + Math.sin(a) * (R - 20)); });
  // heading bug (magenta triangle, top)
  x.fillStyle = "#FF5BD8"; x.beginPath(); x.moveTo(cx, cy - R + 13); x.lineTo(cx - 6, cy - R + 2); x.lineTo(cx + 6, cy - R + 2); x.closePath(); x.fill();
  // sweep
  const ang = reduceMotion ? -Math.PI / 2 : ((t % period) / period) * Math.PI * 2 - Math.PI / 2;
  for (let i = 0; i < 28; i++){
    const a0 = ang - i * 0.035;
    x.fillStyle = col + Math.max(0, 70 - i * 2.5).toString(16).padStart(2, "0").slice(0, 2);
    x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, R - 2, a0 - 0.035, a0); x.closePath(); x.fill();
  }
  x.strokeStyle = col; x.lineWidth = 2; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(ang) * (R - 2), cy + Math.sin(ang) * (R - 2)); x.stroke();
  // state rings
  if (st === "listening"){
    const p = (t % 1100) / 1100; x.strokeStyle = "rgba(255,91,216," + (1 - p) + ")"; x.lineWidth = 2;
    x.beginPath(); x.arc(cx, cy, R * (.2 + p * .8), 0, 7); x.stroke();
  }
  if (st === "speaking"){
    x.strokeStyle = "#46E08A"; x.lineWidth = 2; x.beginPath();
    for (let d = 0; d <= 360; d += 4){
      const a = d * Math.PI / 180, amp = Math.sin(d * .21 + t / 90) * Math.sin(d * .07 + t / 210) * R * .07;
      const rr = R * .45 + amp; const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
      d ? x.lineTo(px, py) : x.moveTo(px, py);
    }
    x.stroke();
  }
  // blips = brains
  x.font = Math.round(R * .075) + "px B612, sans-serif";
  for (const b of scopeBlips()){
    const a = (b.deg - 90) * Math.PI / 180, bx = cx + Math.cos(a) * R * b.r, by = cy + Math.sin(a) * R * b.r;
    let diff = ((ang - a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2); const glow = b.on ? Math.max(.35, 1 - diff / 3) : .25;
    x.fillStyle = b.on ? "rgba(70,224,138," + glow + ")" : "rgba(134,160,195,.35)";
    x.beginPath(); x.arc(bx, by, b.on ? 4.5 : 3.5, 0, 7); x.fill();
    x.fillStyle = b.on ? "rgba(230,240,255," + Math.max(.5, glow) + ")" : "rgba(134,160,195,.5)";
    x.fillText(b.name, bx, by + R * .1);
  }
  // centre label
  if (showLabel){
    const lbl = { idle: "Tap to talk", listening: "Listening", thinking: "Thinking", speaking: "Speaking" }[st];
    x.fillStyle = "#071324cc"; x.beginPath(); x.roundRect ? x.roundRect(cx - R * .36, cy - R * .11, R * .72, R * .22, 6) : x.rect(cx - R * .36, cy - R * .11, R * .72, R * .22); x.fill();
    x.fillStyle = col; x.font = "700 " + Math.round(R * .1) + "px B612, sans-serif"; x.fillText(lbl, cx, cy + 1);
  }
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
    <div class="qgrid">${actions.map(([ic, l], i) => `<button class="qa" data-qa="${i}">${svg(ICON[ic])}${l}</button>`).join("")}</div>
    <div class="section-title">Up next</div>
    <div class="card upnext">${due.length ? due.map(t => `<div class="it"><span class="when">${t.due ? fmt(t.due) : "Anytime"}</span><span>${esc(t.text)}</span></div>`).join("")
      : '<div class="sub">Nothing scheduled. Tap the mic and say "remind me to…"</div>'}</div>
    ${lastA ? `<div class="section-title">Last reply</div><button class="card" id="lastReply" style="width:100%;text-align:left;color:var(--text);border-left:3px solid var(--cyan)"><div class="sub" style="margin-bottom:4px">${lastA.provider ? esc(PROV[lastA.provider].name) : "HUNTER"}</div>${esc(plain(lastA.content).slice(0, 140))}${plain(lastA.content).length > 140 ? "…" : ""}</button>` : ""}`;
  document.getElementById("homeScope").onclick = () => document.getElementById("fab").click();
  H.querySelectorAll("[data-qa]").forEach(b => b.onclick = () => actions[+b.dataset.qa][2]());
  const lr = document.getElementById("lastReply"); if (lr) lr.onclick = () => navBtn("chatView").click();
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
