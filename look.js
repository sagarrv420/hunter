/* HUNTER look: the bike's colours in blocks, picture headers, and the bike-to-robot transition between screens.
   Loaded last. It only watches the screens change; it never decides where a tap goes. */
"use strict";
(function(){
const A = HunterArt, main = document.querySelector("main");

/* The new look was designed dark, so everyone starts there once. Light stays available in Settings. */
if (S.look !== 2){ S.look = 2; S.theme = "dark"; saveS(); applyTheme(); paintSeg(); }

document.head.insertAdjacentHTML("beforeend", `<style>
html,body{font-weight:500}
header{background:var(--ink);color:var(--cream)}
.logo{color:var(--cream);font-weight:800;font-stretch:118%}
.chip,.gear{background:#313B40;border-color:transparent;color:var(--cream)}
.gear{border-radius:50%;width:44px;height:44px}
.chip{min-height:44px;border-radius:22px;padding:6px 14px;font-weight:700}
nav{background:var(--ink);border:0;align-items:center;justify-content:space-between;gap:2px;padding:9px 12px calc(10px + env(safe-area-inset-bottom))}
nav button[data-v]{flex:0 1 auto;min-width:48px;height:54px;border-radius:27px;padding:0 11px;flex-direction:row;justify-content:center;gap:7px;color:var(--cream);font-size:0;font-weight:700}
nav button[data-v].active{background:#313B40;color:var(--cream);font-size:15.5px;padding:0 14px}
nav button .pill,nav button.active .pill{width:24px;height:24px;background:none}
nav button.hide{display:none}
nav .fabwrap{flex:0 0 62px}
#fab{width:62px;height:62px;margin:0;border-radius:50%;background:#E09A52;color:var(--ink);box-shadow:none}
#fab.live{animation:fabLive 1.4s infinite}
@keyframes fabLive{50%{box-shadow:0 0 0 9px #E09A5255}}
nav svg,.qa svg,.h2-mic svg,.iconbtn svg{stroke-linecap:round;stroke-linejoin:round}

/* picture header */
.jhero{position:relative;overflow:hidden;margin:-10px -14px 14px;padding:16px;min-height:128px;color:var(--cream);background:#33444D;box-sizing:border-box}
.jbg{position:absolute;left:0;bottom:0;width:100%;display:block}
.jhero>:not(.jbg):not(.jbike){position:relative;z-index:2}
.jhero:not(.jhome)::before{content:"";position:absolute;z-index:1;inset:0;background:linear-gradient(90deg,#33444D 44%,#33444D00 74%)}
.jhead{display:flex;align-items:center;gap:12px;min-height:48px}
.jhero h1,.jhero h2{margin:0;font:800 30px/1.02 var(--head);font-stretch:116%;letter-spacing:-.02em;color:var(--cream);text-wrap:balance}
.jhead h2{max-width:52%;font-size:27px}
.jhero .back{flex:none;width:48px;height:48px;border-radius:50%;padding:0;background:var(--ink);color:var(--cream);display:grid;place-items:center}
.jx{font-size:16px;font-weight:600;margin-top:12px}
.jbig{font:800 38px/1.1 var(--head);font-stretch:114%;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.jhome{height:262px;padding:18px 18px}
.jbike{position:absolute;right:2px;bottom:12px;width:63%;max-width:270px}
.greet{font:800 clamp(25px,8.1vw,34px)/1 var(--head);font-stretch:116%;letter-spacing:-.02em;margin:0 0 10px}
.jday{font-weight:600}

/* home */
.h2-ask{position:relative;background:var(--cream);color:var(--ink);border:0;border-radius:30px;margin-top:-36px;padding:5px 5px 5px 18px}
.h2-ask input{color:var(--ink);font-size:16.5px}.h2-ask input::placeholder{color:#454C4F;opacity:1}
.h2-mic{width:50px;height:50px;flex-basis:50px;background:var(--ink);color:var(--cream)}.h2-mic svg{width:24px;height:24px}
.h2-probs{margin:0 0 46px}.h2-probs button{min-height:40px}
#updBanner{margin:0 0 46px!important}.h2-probs+#updBanner{margin-top:-36px!important}
.qgrid{margin-top:10px}
.qa{border:0;color:var(--cream);height:92px;padding:12px;align-items:flex-start;justify-content:space-between;text-align:left;font-size:15px;font-weight:700;line-height:1.1;border-radius:18px}
.qa .ic{width:26px;height:26px;background:none;border-radius:0;color:inherit}.qa svg{width:26px;height:26px}
.qa:nth-child(1){background:var(--c1);border-top-left-radius:42px;padding-left:16px}.qa:nth-child(2){background:var(--c2)}.qa:nth-child(3){background:var(--c3);border-top-right-radius:42px}
.qa:nth-child(4){background:var(--c4);border-bottom-left-radius:42px;padding-left:16px}.qa:nth-child(5){background:var(--c5)}.qa:nth-child(6){background:var(--c6);border-bottom-right-radius:42px}
.jlink{display:block;margin:2px 0 0 auto;background:none;border:0;min-height:44px;padding:0 6px;font-size:14.5px;font-weight:600;color:var(--muted)}
.jmoney,.jtasks,.jspends{display:block;width:calc(100% + 28px);margin:14px -14px 0;padding:20px 20px 46px;border:0;border-radius:34px 34px 0 0;color:var(--cream);text-align:left;box-sizing:border-box}
.jmoney{background:var(--c2)}
.jmoney b{display:block;font:800 clamp(38px,13vw,54px)/1 var(--head);font-stretch:116%;letter-spacing:-.02em;font-variant-numeric:tabular-nums;margin:8px 0 4px}
.jrow{display:flex;justify-content:space-between;gap:10px;font-size:16.5px;font-weight:600}
.jbar{display:block;height:16px;border-radius:8px;background:var(--ink);overflow:hidden;margin-top:10px}.jbar i{display:block;height:100%;background:#E09A52}.jbar i.over{background:#F59A86}
.jtasks{background:var(--c1);margin-top:-26px;padding-bottom:22px}
.jtasks .h2-sub{font:800 22px/1.1 var(--head);font-stretch:114%;color:inherit;margin-bottom:6px}
.jtasks .sub{color:inherit}.jtasks .h2-task{color:inherit;min-height:44px;font-size:16.5px;font-weight:600}.jtasks .h2-task input{accent-color:var(--ink)}
.jtasks .h2-task .when,.jtasks .chipb{background:var(--ink);color:var(--cream);border:0}
.jtasks .h2-tasks{border-color:#EDE8DD55;margin-top:8px}
.jmoney+.jtasks:last-child,.jtasks:last-child{margin-bottom:-20px;padding-bottom:30px}
.jspends{background:var(--panel);color:var(--text);margin-top:-6px;margin-bottom:-20px;padding-bottom:26px}
.jspends .section-title{margin-top:0}.jspends .card{background:none;border:0;padding:0}
.section-title{font:800 20px var(--head);font-stretch:114%}

/* cards, buttons, tools */
.card{border-color:transparent;border-radius:26px 10px 26px 10px;padding:16px}
.card h3{font:800 17px var(--head);font-stretch:110%;color:var(--text)}
.btn,.chipb{border-color:transparent;background:var(--soft);font-weight:700;border-radius:22px;min-height:40px}
.btn{min-height:44px;font-size:15px}.btn.primary,.chipb.on{background:var(--brand);color:var(--brand-ink)}
.iconbtn{border-color:transparent;background:var(--soft)}
.big{font-weight:800;font-stretch:114%}
.tgrid{grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}
.tile{grid-column:span 2;min-height:114px;border:0;border-radius:14px;padding:12px;color:var(--cream);display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;gap:8px}
.tile i{width:auto;height:auto;background:none;border-radius:0}.tile b{font:800 16px/1.1 var(--head);margin:auto 0 0}.tile span{color:inherit;font-size:13.5px;line-height:1.2;margin-top:-4px}
.tile.lg{grid-column:span 3;min-height:136px;padding:16px}.tile.lg b{font-size:21px}.tile.lg span{font-size:14.5px}
.tile.half{grid-column:span 3}.tile.wide{grid-column:span 6;min-height:76px;flex-direction:row;align-items:center;justify-content:flex-start;gap:14px;padding:12px 22px}.tile.wide b{margin:0;font-size:18px}.tile.wide span{margin:0 0 0 auto}
.blocks{display:flex;gap:6px;height:212px;margin:4px 0 14px}
.blocks>div{min-width:0;display:flex;flex-direction:column;gap:6px}.blocks .brow{display:flex;gap:6px;min-height:0}
.blk{min-width:0;min-height:0;overflow:hidden;border-radius:8px;color:var(--cream);padding:12px 14px;display:flex;flex-direction:column;justify-content:space-between}
.blk span{font-size:15px;font-weight:600;line-height:1.15;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.blk b{font:800 21px/1.05 var(--head);font-variant-numeric:tabular-nums;white-space:nowrap}
.blk.sm{padding:9px 8px}.blk.sm span{font-size:13px;font-stretch:84%}.blk.sm b{font-size:15.5px;font-stretch:90%}
.blocks>div:first-child>.blk:first-child{border-top-left-radius:38px;padding-left:20px}.blocks>div:first-child>.blk:last-child{border-bottom-left-radius:38px;padding-left:20px}
.blocks>div:last-child>.blk:first-child{border-top-right-radius:38px}.blocks>div:last-child>.blk:last-child,.blocks .brow .blk:last-child{border-bottom-right-radius:26px}
.xp-now{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:0 4px 8px;font-size:16px;font-weight:600}
.xp-h{font:800 18px var(--head);font-stretch:112%}
.xp-add{min-height:58px;border-radius:29px;font-size:19px;font-weight:800}
.xp-tile{border:0;color:var(--cream);background:var(--c2)}.xp-tile:nth-child(2){background:var(--c5)}.xp-tile:nth-child(3){background:var(--c3)}.xp-tile .k{color:inherit}
.xp-row .ic{width:46px;height:46px;border-radius:24px 8px 24px 24px;background:var(--c5);display:grid;place-items:center}
.xp-row:nth-child(4n) .ic{background:var(--c3)}.xp-row:nth-child(4n+1) .ic{background:var(--c4)}.xp-row:nth-child(4n+2) .ic{background:var(--c1)}
.xp-row b{font-size:17px}.xp-row .v{font-size:18px;font-weight:800}.xp-row .s{font-size:13.5px}
.xp-sheet>div{background:var(--panel);border-radius:34px 34px 0 0;padding-top:20px}
.xp-sheet input,.xp-sheet textarea,.xp-sheet select{background:var(--bg)}
#dashView .grid>.card:nth-child(-n+4){color:var(--cream);border-radius:14px}
#dashView .grid>.card:nth-child(-n+4) :is(h3,.sub,.big){color:inherit!important}
#dashView .grid>.card:nth-child(1){background:var(--c2);border-top-left-radius:38px;padding-left:20px}#dashView .grid>.card:nth-child(2){background:var(--c1);border-top-right-radius:38px}
#dashView .grid>.card:nth-child(3){background:var(--c3);border-bottom-left-radius:38px;padding-left:20px}#dashView .grid>.card:nth-child(4){background:var(--c5);border-bottom-right-radius:38px}

/* chat and voice */
.msg{border:0!important;padding:13px 17px;font-size:17px;line-height:1.35}
.msg.user{background:var(--c1);color:var(--cream);border-radius:26px 26px 6px 26px}
.msg.assistant{border-radius:6px 26px 26px 26px;background:var(--panel)}
#chatHero{flex:none;margin:0;min-height:104px;display:flex;align-items:center}
@media (max-height:560px){#chatHero{display:none}}
.suggest button{border:0;color:var(--cream);font-weight:700;min-height:44px;border-radius:22px;font-size:15px;background:var(--c2)}
.suggest button:nth-child(4n+2){background:var(--c3)}.suggest button:nth-child(4n+3){background:var(--c5)}.suggest button:nth-child(4n){background:var(--c4)}
.composer textarea{border-radius:24px}
.iconbtn.primary{background:var(--brand)}
#orb{position:relative;border:0;background:none;color:inherit;padding:0;width:min(62vw,250px)}
#orb svg{position:relative;display:block;width:100%;max-height:46vh}
#orb::before{content:"";position:absolute;inset:14% 4%;border-radius:50%;background:var(--soft)}
#orb.listening::before{animation:orbRing 1.3s infinite ease-out}@keyframes orbRing{from{transform:scale(.8);opacity:1}to{transform:scale(1.35);opacity:0}}
#orb.thinking svg{animation:orbTilt 1s infinite ease-in-out alternate}@keyframes orbTilt{from{transform:rotate(-3deg)}to{transform:rotate(3deg)}}
#orb.speaking svg{animation:orbTalk .32s infinite ease-in-out alternate}@keyframes orbTalk{to{transform:translateY(-7px)}}

/* transition */
section.view.active{animation:none}
.jsnap{position:absolute;inset:0;z-index:5;overflow:hidden;background:var(--bg);pointer-events:none}
#jfx{position:fixed;inset:0;z-index:70;overflow:hidden;visibility:hidden}#jfx.on{visibility:visible}
#jfx i{position:absolute;top:0;bottom:0;width:50.5%;transform:translateX(-101%);will-change:transform}#jfx i:first-child{left:0}#jfx i:nth-child(2){right:0;transform:translateX(101%)}
#jstage{position:absolute;left:50%;top:50%;width:400px;height:420px;margin:-220px 0 0 -200px;overflow:visible;will-change:transform}
</style>`);

/* ---------- picture headers ---------- */
const plain = t => t.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "").trim();
const TILE = { expenses: ["wallet", "--c2"], loan: ["home", "--c1"], phone: ["phone", "--c6"], photos: ["photo", "--c3"], image: ["brush", "--c5"], work: ["work", "--c4"], tasks: ["check", "--c6"], memory: ["note", "--c2"], spend: ["flow", "--c3"] };
function dressTiles(g){
  const all = [...g.querySelectorAll(".tile")], order = Object.keys(TILE), rank = b => { const i = order.indexOf(b.dataset.go); return i < 0 ? 99 : i; };
  all.sort((a, b) => rank(a) - rank(b)).forEach(b => g.append(b));
  const big = all.filter(b => /^(expenses|loan)$/.test(b.dataset.go)), wide = all.filter(b => b.dataset.go === "spend"), rest = all.filter(b => !big.includes(b) && !wide.includes(b)), odd = rest.length % 3;
  all.forEach(b => { const [ic, c] = TILE[b.dataset.go] || ["", "--c6"], i = b.querySelector("i"), isBig = big.includes(b), n = rest.length - rest.indexOf(b);
    b.className = "tile" + (isBig ? " lg" : wide.includes(b) || (rest.includes(b) && odd === 1 && n === 1) ? " wide" : rest.includes(b) && odd === 2 && n <= 2 ? " half" : "");
    b.style.background = `var(${c})`; if (ic && i) i.innerHTML = A.icon(ic, isBig ? 36 : 27); });
  if (big[0]) big[0].style.borderTopLeftRadius = "40px"; if (big[1]) big[1].style.borderTopRightRadius = "40px";
  if (wide[0]) wide[0].style.borderRadius = "14px 14px 38px 38px";
}
const PIC = { expenses: "tank", loan: "wheel", phone: "bars", photos: "front", image: "tank", editor: "tank", work: "engine", tasks: "rear", memory: "helmet", spend: "engine" };
function heroEl(h, view, y){ const d = document.createElement("div"); d.className = "jhero"; d.innerHTML = A.road(h, view, y); d.style.minHeight = h + "px"; return d; }
/* Give the Tools screen on show a picture header. Moves the panel's own back button and title into it, so their actions stay. */
function dress(){
  if (TV.querySelector(":scope > .jhero")) return;
  const g = TV.querySelector(".tgrid");
  if (g){
    const d = heroEl(150, "front", 84); d.insertAdjacentHTML("beforeend", '<h1 style="font-size:44px;padding:22px 4px">Tools</h1>');
    TV.prepend(d); dressTiles(g); return;
  }
  const h2 = TV.querySelector(".panel h2"); if (!h2) return;
  const back = TV.querySelector(".back"), extra = TV.querySelector(".jx");
  const d = heroEl(extra ? 176 : 128, PIC[currentPanel] || "front", extra ? 100 : 66), row = document.createElement("div"); row.className = "jhead";
  if (back){ back.setAttribute("aria-label", back.textContent.replace("‹", "Back to").trim()); back.innerHTML = A.icon("back", 24); row.append(back); }
  h2.textContent = plain(h2.textContent); row.append(h2); d.append(row); if (extra) d.append(extra);
  TV.prepend(d);
  const tabs = TV.querySelector(".xp-tabs"), on = tabs && tabs.querySelector(".on"); if (on) tabs.scrollLeft = on.offsetLeft - tabs.offsetLeft - 60;
}
new MutationObserver(dress).observe(TV, { childList: true }); dress();
{
  const dv = document.getElementById("dashView"), top = dv.firstElementChild, d = heroEl(128, "tank", 96);
  top.style.margin = "0"; top.style.minHeight = "48px"; d.append(top); dv.prepend(d);
  const s = heroEl(128, "engine", 64); s.insertAdjacentHTML("beforeend", '<div class="jhead"><h2>Settings</h2></div>'); setView.prepend(s);
  const c = heroEl(104, "helmet", 56); c.id = "chatHero"; c.insertAdjacentHTML("beforeend", "<h2>Ask HUNTER</h2>"); document.getElementById("chatView").prepend(c);
  document.getElementById("orb").innerHTML = `<svg viewBox="60 20 280 370" aria-hidden="true">${A.draw(1)}</svg>`;
}

/* ---------- transition setting ---------- */
document.getElementById("themeSeg").closest(".card").insertAdjacentHTML("beforeend", `<h3 style="margin-top:16px">Bike transition</h3><div class="seg" id="fxSeg"><button data-f="quick">Quick</button><button data-f="full">Full</button><button data-f="off">Off</button></div>
  <div class="hint">Your bike becomes the robot when you open a screen. Tap during it to skip.</div>`);
const fxMode = () => S.fx || "quick";
const paintFx = () => document.querySelectorAll("#fxSeg button").forEach(b => { b.classList.toggle("on", b.dataset.f === fxMode()); b.setAttribute("aria-pressed", b.dataset.f === fxMode()); });
document.querySelectorAll("#fxSeg button").forEach(b => b.onclick = () => { S.fx = b.dataset.f; saveS(); paintFx(); if (S.fx !== "off") play("setView", true); }); paintFx();

/* ---------- the transition ---------- */
const { draw, seg, io, mix } = A, SPEED = { quick: .5, full: 1 };
const COLOR = { homeView: "#8A343A", chatView: "#35586A", toolsView: "#566066", dashView: "#35586A", voiceView: "#566066", setView: "#875A26", loan: "#8A343A", expenses: "#35586A", photos: "#566066", image: "#875A26", work: "#875A26", phone: "#35586A", sheet: "#8A343A" };
document.body.insertAdjacentHTML("beforeend", '<div id="jfx" aria-hidden="true"><i></i><i></i><svg id="jstage" viewBox="0 0 400 420"></svg></div>');
const fx = document.getElementById("jfx"), [dl, dr] = fx.children, st = document.getElementById("jstage"), calm = matchMedia("(prefers-reduced-motion: reduce)");
let stop = null, snap = null;

const activeView = () => { const v = main.querySelector("section.view.active"); return v ? v.id : ""; };
const where = () => { const v = activeView(); if (v !== "toolsView" || currentPanel === "home") return v; const t = TV.querySelector(".xp-tabs .on"); return currentPanel + (t ? ":" + t.dataset.xtab : ""); };
const depth = k => k === "homeView" ? 0 : /^(chat|tools|dash|voice)View$/.test(k) ? 1 : k === "editor" || /^expenses:(?!home)/.test(k) ? 3 : 2;

/* fwd: the bike rides in, stands up as the robot and throws the doors open. Back: the robot folds into the bike and rides off, wiping in the screen. */
function play(key, fwd, shut){
  if (stop) stop();
  const sp = SPEED[fxMode()] || .5, T = (fwd ? 1500 : 1400) * sp, W = innerWidth, k = Math.min(1, W / 400) * .94, t0 = performance.now(); let raf = 0, closed = false;
  const close = () => { if (!closed){ closed = true; if (shut) shut(); } };
  dl.style.background = dr.style.background = COLOR[key.split(":")[0]] || "#35586A"; fx.classList.add("on"); fx.style.clipPath = "";
  const end = stop = () => { if (stop !== end) return; stop = null; close(); cancelAnimationFrame(raf); clearTimeout(guard); fx.classList.remove("on"); fx.style.clipPath = ""; st.innerHTML = ""; };
  const guard = setTimeout(end, T + 500);   // never leave the doors shut, even if the phone pauses animation
  const doors = o => { dl.style.transform = `translateX(${-o * 101}%)`; dr.style.transform = `translateX(${o * 101}%)`; };
  const stage = (x, y, z, o) => { st.style.transform = `translate(${x}px,${y}px) scale(${z})`; st.style.opacity = o; };
  const road = (x, a) => { let h = ""; for (let i = 0; i < 7; i++) h += `<rect x="${-120 - i * 47 % 260 - x % 90}" y="${190 + i * 29}" width="${90 + i * 31 % 70}" height="5" rx="2.5" fill="#EDE8DD" opacity="${a * .5}"/>`; return h; };
  const frame = now => {
    const t = Math.max(0, now - t0) / T; if (t >= 1) return end();
    const s = io(seg(t, 0, .14)); if (s === 1) close();
    if (fwd){
      const open = io(seg(t, .8, 1)), r = 1 - Math.pow(1 - seg(t, .04, .32), 3), x = mix(-W / 2 - 230, 0, r), hit = seg(t, .72, .8);
      doors(1 - s + open); st.innerHTML = road(x, 1 - r) + draw(seg(t, .27, .72), { ride: x / k });
      stage(x, hit > 0 && hit < 1 ? Math.sin(hit * Math.PI * 3) * 7 * (1 - hit) : 0, k * (1 + open * .9), 1 - seg(open, .35, 1));
    } else {
      const r = Math.pow(seg(t, .62, 1), 2), x = r * (W / 2 + 260), c = Math.max(0, W / 2 + x - 190 * k) * Math.min(1, r * 14);
      doors(1 - s); fx.style.clipPath = r > 0 ? `polygon(${c}px 0,100% 0,100% 100%,${c}px 100%)` : "";
      st.innerHTML = road(x, Math.min(1, r * 5)) + draw(1 - seg(t, .14, .6), { ride: x / k }); stage(x, 0, k * mix(.6, 1, s), s);
    }
    raf = requestAnimationFrame(frame);
  };
  frame(t0);
}
fx.addEventListener("click", e => { e.stopPropagation(); if (stop) stop(); });

/* Keep a still copy of the old screen until the doors shut. The app switches screens right away underneath, so nothing waits for the animation. */
function before(){
  if (snap || stop || fxMode() === "off" || calm.matches || document.hidden) return;
  const v = main.querySelector("section.view.active"); if (!v) return;
  const from = where(), c = v.cloneNode(true), cs = getComputedStyle(v), y = v.scrollTop; snap = c;
  c.className = "jsnap"; c.inert = true; c.style.cssText = `display:${cs.display};flex-direction:column;padding:${cs.padding}`; main.append(c); c.scrollTop = y;
  if (v.id === "chatView"){ const m = c.querySelector("#msgs"); if (m) m.scrollTop = v.querySelector("#msgs").scrollTop; }
  setTimeout(() => {
    const to = where(), drop = () => { c.remove(); if (snap === c) snap = null; };
    if (to === from || stop) return drop();
    play(to, depth(to) >= depth(from), drop);
  }, 0);
}
document.addEventListener("click", e => { if (e.target.closest && e.target.closest("nav button, [data-xtab]")) before(); }, true);   // also fires for the app's own .click() calls
const _open = openPanel; openPanel = function(name){ before(); _open(name); };

/* Pop-up forms, such as Add expense, get the transition too */
new MutationObserver(list => {
  if (stop || snap || fxMode() === "off" || calm.matches) return;
  for (const m of list) for (const n of m.addedNodes) if (n.classList && n.classList.contains("xp-sheet")){ n.style.opacity = "0"; play("sheet", true, () => { n.style.opacity = ""; }); return; }
}).observe(document.body, { childList: true });

window.HunterLook = { dress };
renderHome();
})();
