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
/* the talk button is the headlight */
#fab{width:62px;height:62px;margin:0;border-radius:50%;background:radial-gradient(circle at 36% 30%,#F8E2A6 0 12%,#F0BE72 34%,#E09A52 70%);color:var(--ink);border:4px solid #A9B3A0;box-shadow:0 0 0 2px #313B40}
#fab.live{animation:fabLive 1.4s infinite}
@keyframes fabLive{50%{box-shadow:0 0 0 9px #E09A5255}}
nav svg,.qa svg,.h2-mic svg,.iconbtn svg{stroke-linecap:round;stroke-linejoin:round}

.tile i{color:var(--glow)}

/* picture header */
.jhero{position:relative;overflow:hidden;margin:-10px -14px 14px;padding:16px;min-height:128px;color:var(--cream);background:#39434A;box-sizing:border-box}
.jbg{position:absolute;left:0;bottom:0;width:100%;display:block}
.jhero>:not(.jbg):not(.jbike){position:relative;z-index:2}
.jhero:not(.jhome)::before{content:"";position:absolute;z-index:1;inset:0;background:linear-gradient(90deg,#39434A 44%,#39434A00 74%)}
.jhead{display:flex;align-items:center;gap:12px;min-height:48px}
.jhero h1,.jhero h2{margin:0;font:800 30px/1.02 var(--head);font-stretch:116%;letter-spacing:-.02em;color:var(--cream);text-wrap:balance}
.jhead h2{max-width:52%;font-size:27px}
.jhero .back{flex:none;width:48px;height:48px;border-radius:50%;padding:0;background:var(--ink);color:var(--cream);display:grid;place-items:center}
.jx{font-size:16px;font-weight:600;margin-top:12px}
.jbig{font:800 38px/1.1 var(--head);font-stretch:114%;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.jhome{height:262px;padding:18px 18px}
.jbike{position:absolute;padding:0;border:0;background:none;color:inherit;z-index:1;right:2px;bottom:12px;width:63%;max-width:270px}
.greet{font:800 clamp(25px,8.1vw,34px)/1 var(--head);font-stretch:116%;letter-spacing:-.02em;margin:0 0 10px}
.jday{font-weight:600}
.greet,.jday{pointer-events:none}
.jbike svg{display:block;width:100%;overflow:visible}

/* home */
.h2-ask{position:relative;background:var(--cream);color:var(--ink);border:0;border-radius:30px;margin-top:-36px;padding:5px 5px 5px 18px}
.h2-ask input{color:var(--ink);font-size:16.5px}.h2-ask input::placeholder{color:#454C4F;opacity:1}
.h2-mic{width:50px;height:50px;flex-basis:50px;background:var(--ink);color:var(--cream)}.h2-mic svg{width:24px;height:24px}
.h2-probs{margin:0 0 46px}.h2-probs button{min-height:40px}
#updBanner{margin:0 0 46px!important}.h2-probs+#updBanner{margin-top:-36px!important}
.qgrid{margin-top:10px}
.qa{border:0;color:var(--cream);height:92px;padding:12px;align-items:flex-start;justify-content:space-between;text-align:left;font-size:15px;font-weight:700;line-height:1.1;border-radius:18px}
.qa .ic{width:26px;height:26px;background:none;border-radius:0;color:var(--glow)}.qa svg{width:26px;height:26px}
.qa:nth-child(1){background:var(--c3);border-top-left-radius:42px;padding-left:16px}.qa:nth-child(2){background:var(--c3)}.qa:nth-child(3){background:var(--c3);border-top-right-radius:42px}
.qa:nth-child(4){background:var(--c3);border-bottom-left-radius:42px;padding-left:16px}.qa:nth-child(5){background:var(--c3)}.qa:nth-child(6){background:var(--c3);border-bottom-right-radius:42px}
.jlink{display:block;margin:2px 0 0 auto;background:none;border:0;min-height:44px;padding:0 6px;font-size:14.5px;font-weight:600;color:var(--muted)}
.jmoney,.jtasks,.jspends{display:block;width:calc(100% + 28px);margin:14px -14px 0;padding:20px 20px 46px;border:0;border-radius:34px 34px 0 0;color:var(--cream);text-align:left;box-sizing:border-box}
.jmoney{background:var(--c2);padding-bottom:22px}
.jrow{display:flex;justify-content:space-between;gap:10px;font-size:16.5px;font-weight:600}
.jgauge{display:block;width:min(100%,310px);margin:12px auto 0;font-family:var(--head);font-variant-numeric:tabular-nums}
.jneedle{transform-box:view-box;transform-origin:150px 150px;transform:rotate(var(--a))}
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
#dashView .grid>.card:nth-child(1){background:var(--c3);border-top-left-radius:38px;padding-left:20px}#dashView .grid>.card:nth-child(2){background:var(--c3);border-top-right-radius:38px}
#dashView .grid>.card:nth-child(3){background:var(--c3);border-bottom-left-radius:38px;padding-left:20px}#dashView .grid>.card:nth-child(4){background:var(--c3);border-bottom-right-radius:38px}

/* chat and voice */
.msg{border:0!important;padding:13px 17px;font-size:17px;line-height:1.35}
.msg.user{background:var(--c1);color:var(--cream);border-radius:26px 26px 6px 26px}
.msg.assistant{border-radius:6px 26px 26px 26px;background:var(--panel)}
#chatHero{flex:none;margin:0;min-height:104px;display:flex;align-items:center}
@media (max-height:560px){#chatHero{display:none}}
.suggest button{border:0;color:var(--cream);font-weight:700;min-height:44px;border-radius:22px;font-size:15px;background:var(--c3)}
.suggest button:nth-child(4n+2){background:var(--c3)}.suggest button:nth-child(4n+3){background:var(--c3)}.suggest button:nth-child(4n){background:var(--c3)}
.composer textarea{border-radius:24px}
.iconbtn.primary{background:var(--brand)}
#orb{position:relative;border:0;background:none;color:inherit;padding:0;width:min(62vw,250px)}
#orb svg{position:relative;display:block;width:100%;max-height:46vh}
#orb::before{content:"";position:absolute;inset:14% 4%;border-radius:50%;background:var(--soft)}
#orb.listening::before{animation:orbRing 1.3s infinite ease-out}@keyframes orbRing{from{transform:scale(.8);opacity:1}to{transform:scale(1.35);opacity:0}}
#orb.thinking svg{animation:orbTilt 1s infinite ease-in-out alternate}@keyframes orbTilt{from{transform:rotate(-3deg)}to{transform:rotate(3deg)}}
#orb.speaking svg{animation:orbTalk .32s infinite ease-in-out alternate}@keyframes orbTalk{to{transform:translateY(-7px)}}

/* ---------- motion ----------
   .jin is on a screen for a moment after it opens: things arrive once and then hold still.
   Loops run only in the header on show and wind down after a while (see ride), to save battery. */
.jw{transform-box:fill-box;transform-origin:center;animation:jspin .9s linear infinite}@keyframes jspin{to{transform:rotate(360deg)}}
#jfx .jw,.jmini .jw,#orb .jw{animation:none}
.jroad{animation:jroad .5s linear infinite}@keyframes jroad{from{stroke-dashoffset:0}to{stroke-dashoffset:64}}
.jposts{animation:jposts 2.1s linear infinite}@keyframes jposts{to{transform:translateX(-130px)}}
.jsusp{animation:jsusp .42s ease-in-out infinite alternate}@keyframes jsusp{to{transform:translateY(-2.5px)}}
.jhero .jb,.jhero .jl{animation:jlamp 3.4s ease-in-out infinite}@keyframes jlamp{50%{opacity:.62}}
.jhero .je,#orb .je{animation:jblink 4s infinite}@keyframes jblink{0%,92%,100%{opacity:1}95%{opacity:.1}}
#orb .jl{animation:jcore 2.2s ease-in-out infinite}@keyframes jcore{50%{opacity:.45}}
#orb svg{animation:jbreathe 3s ease-in-out infinite}@keyframes jbreathe{50%{transform:translateY(-5px)}}
.jin .jbike{animation:jrideIn .95s cubic-bezier(.15,.75,.25,1) backwards}@keyframes jrideIn{from{transform:translateX(-170%)}}
.jin .jcam{animation:jpan .8s cubic-bezier(.15,.75,.25,1) backwards}@keyframes jpan{from{transform:translateX(-330px)}}
.jin :is(.greet,.jday,.jhead h2,.jhero h1){animation:jfade .5s backwards}@keyframes jfade{from{opacity:0;transform:translateX(-14px)}}
.jin :is(.qa,.tile,.blk){animation:jpop .5s cubic-bezier(.2,1.3,.4,1) backwards;animation-delay:calc(var(--i,0)*45ms)}@keyframes jpop{from{opacity:0;transform:translateY(26px) scale(.86)}}
.jin :is(.card,.jmoney,.jtasks,.jspends){animation:jrise .5s cubic-bezier(.2,.8,.3,1) backwards}@keyframes jrise{from{opacity:0;transform:translateY(30px)}}
.jin .xp-row{animation:jslide .45s cubic-bezier(.2,.8,.3,1) backwards;animation-delay:calc(var(--i,0)*45ms)}@keyframes jslide{from{opacity:0;transform:translateX(46px)}}
.jin :is(.xp-cols i,.lg-month .bars i){transform-origin:bottom;animation:jgrow .7s cubic-bezier(.2,1,.3,1) backwards}@keyframes jgrow{from{transform:scaleY(0)}}
.jin :is(.xp-bar .t i,.lg-row .trk i,.xp-meter i,#hl .bar){transform-origin:left;animation:jstretch .8s cubic-bezier(.2,1,.3,1) backwards}@keyframes jstretch{from{transform:scaleX(0)}}
/* ignition: like the real dial, the needle sweeps round once and settles */
.jignite .jneedle{animation:jneedle 1.5s cubic-bezier(.45,.05,.3,1) backwards}@keyframes jneedle{0%{transform:rotate(-125deg)}48%{transform:rotate(125deg)}}
.jignite .jarc{stroke-dasharray:1 1;animation:jarc .8s .7s ease-out backwards}@keyframes jarc{from{stroke-dashoffset:1}}
/* a sweep of headlight across the tiles as they arrive */
.qa,.tile{position:relative;overflow:hidden}
.qa::after,.tile::after{content:"";position:absolute;inset:-20% auto -20% 0;width:55%;transform:translateX(-160%) skewX(-18deg);background:linear-gradient(90deg,transparent,#F3D27E40,transparent);pointer-events:none}
.jin :is(.qa,.tile)::after{animation:jsweep .8s calc(.35s + var(--i,0)*45ms)}@keyframes jsweep{to{transform:translateX(330%) skewX(-18deg)}}
:is(.qa,.tile):active :is(.ic,i){transform:scale(1.25) rotate(-8deg)}.qa .ic,.tile i{transition:transform .15s}
/* thinking: a wheel rolls instead of three dots */
.typing{width:74px;height:24px;position:relative}.typing i:nth-child(n+2){display:none}
.typing i{width:22px;height:22px;background:radial-gradient(circle,#E09A52 0 3px,transparent 4px);border:4px dashed #A9B3A0;box-sizing:border-box;animation:jroll 1.1s ease-in-out infinite alternate}@keyframes jroll{to{transform:translateX(50px) rotate(260deg)}}
/* a finished task: the bike rides over it */
.h2-task{position:relative}.h2-task .jmini{position:absolute;left:0;bottom:3px;width:58px;animation:jcross .8s cubic-bezier(.5,.1,.7,.9) forwards}@keyframes jcross{from{transform:translateX(-70px)}to{transform:translateX(105vw)}}
.h2-task.gone::after{content:"";position:absolute;left:30px;right:0;top:50%;height:3px;border-radius:2px;background:#E09A52;transform-origin:left;animation:jstretch .6s ease-in backwards}
/* sliders: the bike rides along a road */
#hl input[type=range],#sRate{-webkit-appearance:none;appearance:none;width:100%;height:56px;min-height:56px;background:none;border:0;padding:0;margin:4px 0 0}
#hl input[type=range]::-webkit-slider-runnable-track,#sRate::-webkit-slider-runnable-track{height:14px;margin-top:32px;border-radius:7px;background:repeating-linear-gradient(90deg,#EDE8DD99 0 12px,transparent 12px 22px) 6px 6px/calc(100% - 12px) 2px no-repeat,#0C0F10}
#hl input[type=range]::-webkit-slider-thumb,#sRate::-webkit-slider-thumb{-webkit-appearance:none;width:66px;height:50px;margin-top:-41px;border:0;background:${A.thumb()} center bottom/contain no-repeat}
:root:not([data-theme="dark"]) :is(#hl input[type=range],#sRate)::-webkit-slider-runnable-track{background-color:#414B51}
html.jstill *,html.jstill *::before,html.jstill *::after{animation:none!important}

/* transition */
section.view.active{animation:none}section.view{overflow-x:hidden}
.jsnap{position:absolute;inset:0;z-index:5;overflow:hidden;background:var(--bg);pointer-events:none}
#jfx{position:fixed;inset:0;z-index:70;overflow:hidden;visibility:hidden}#jfx.on{visibility:visible}
#jfx i{position:absolute;top:0;bottom:0;width:50.5%;transform:translateX(-101%);will-change:transform}#jfx i:first-child{left:0}#jfx i:nth-child(2){right:0;transform:translateX(101%)}
#jstage{position:absolute;left:50%;top:50%;width:400px;height:420px;margin:-220px 0 0 -200px;overflow:visible;will-change:transform}
</style>`);

/* ---------- picture headers ---------- */
const plain = t => t.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "").trim();
const TILE = { expenses: ["wallet", "--c2"], loan: ["home", "--c2"], phone: ["phone", "--c3"], photos: ["photo", "--c3"], image: ["brush", "--c3"], work: ["work", "--c3"], tasks: ["check", "--c3"], memory: ["note", "--c3"], spend: ["flow", "--c3"] };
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
  <div class="hint">Your bike becomes the robot when you open a screen. Tap during it to skip.</div>
  <h3 style="margin-top:16px">Moving pictures</h3><div class="seg" id="mvSeg"><button data-m="on">On</button><button data-m="off">Off</button></div><div class="hint">The riding bike, needle and light effects. Turn off to save battery.</div>`);
const fxMode = () => S.fx || "quick";
const paintFx = () => document.querySelectorAll("#fxSeg button").forEach(b => { b.classList.toggle("on", b.dataset.f === fxMode()); b.setAttribute("aria-pressed", b.dataset.f === fxMode()); });
document.querySelectorAll("#fxSeg button").forEach(b => b.onclick = () => { S.fx = b.dataset.f; saveS(); paintFx(); if (S.fx !== "off") play(true); }); paintFx();
const paintMv = () => { document.documentElement.classList.toggle("jstill", S.motion === false); document.querySelectorAll("#mvSeg button").forEach(b => { const on = (b.dataset.m === "off") === (S.motion === false); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }); };
document.querySelectorAll("#mvSeg button").forEach(b => b.onclick = () => { S.motion = b.dataset.m === "on"; saveS(); paintMv(); if (S.motion) ride(); }); paintMv();

/* ---------- the transition ---------- */
const { draw, seg, io, mix } = A, SPEED = { quick: .5, full: 1 };
const DOOR = "#566269";   // light enough for the black bike to stand out
document.body.insertAdjacentHTML("beforeend", '<div id="jfx" aria-hidden="true"><i></i><i></i><svg id="jstage" viewBox="0 0 400 420"></svg></div>');
const fx = document.getElementById("jfx"), [dl, dr] = fx.children, st = document.getElementById("jstage"), calm = matchMedia("(prefers-reduced-motion: reduce)");
let stop = null, snap = null;

const activeView = () => { const v = main.querySelector("section.view.active"); return v ? v.id : ""; };
const where = () => { const v = activeView(); if (v !== "toolsView" || currentPanel === "home") return v; const t = TV.querySelector(".xp-tabs .on"); return currentPanel + (t ? ":" + t.dataset.xtab : ""); };
const depth = k => k === "homeView" ? 0 : /^(chat|tools|dash|voice)View$/.test(k) ? 1 : k === "editor" || /^expenses:(?!home)/.test(k) ? 3 : 2;

/* fwd: the bike rides in, stands up as the robot and throws the doors open. Back: the robot folds into the bike and rides off, wiping in the screen. */
function play(fwd, shut, iris){
  if (stop) stop();
  const sp = SPEED[fxMode()] || .5, T = (fwd ? 1500 : 1400) * sp, W = innerWidth, k = Math.min(1, W / 400) * .94, t0 = performance.now(); let raf = 0, closed = false, opened = false;
  const close = () => { if (!closed){ closed = true; if (shut) shut(); } };
  dl.style.background = dr.style.background = DOOR; fx.classList.add("on"); fx.style.clipPath = fx.style.webkitMaskImage = "";
  const reveal = () => { if (!opened){ opened = true; enter(); } };
  const end = stop = () => { if (stop !== end) return; stop = null; close(); reveal(); cancelAnimationFrame(raf); clearTimeout(guard); fx.classList.remove("on"); fx.style.clipPath = fx.style.webkitMaskImage = ""; st.innerHTML = ""; };
  const guard = setTimeout(end, T + 500);   // never leave the doors shut, even if the phone pauses animation
  const doors = o => { dl.style.transform = `translateX(${-o * 101}%)`; dr.style.transform = `translateX(${o * 101}%)`; };
  const stage = (x, y, z, o) => { st.style.transform = `translate(${x}px,${y}px) scale(${z})`; st.style.opacity = o; };
  const road = (x, a) => { let h = ""; for (let i = 0; i < 7; i++) h += `<rect x="${-120 - i * 47 % 260 - x % 90}" y="${190 + i * 29}" width="${90 + i * 31 % 70}" height="5" rx="2.5" fill="#EDE8DD" opacity="${a * .5}"/>`; return h; };
  const frame = now => {
    const t = Math.max(0, now - t0) / T; if (t >= 1) return end();
    const s = io(seg(t, 0, .14)); if (s === 1) close();
    if (fwd){
      if (t >= .8) reveal();
      const open = io(seg(t, .8, 1)), r = 1 - Math.pow(1 - seg(t, .04, .32), 3), x = mix(-W / 2 - 230, 0, r), hit = seg(t, .72, .8);
      if (iris && t >= .8){ const R = open * Math.hypot(innerWidth, innerHeight) * .62, m = `radial-gradient(circle at 50% calc(50% - 40px),transparent ${R}px,#F3D27E ${R + 1}px)`; fx.style.webkitMaskImage = m; }
      doors(1 - s + (iris ? 0 : open)); st.innerHTML = road(x, 1 - r) + draw(seg(t, .27, .72), { ride: x / k });
      stage(x, hit > 0 && hit < 1 ? Math.sin(hit * Math.PI * 3) * 7 * (1 - hit) : 0, k * (1 + open * .9), 1 - seg(open, .35, 1));
    } else {
      if (t >= .62) reveal();
      const r = Math.pow(seg(t, .62, 1), 2), x = r * (W / 2 + 260), c = Math.max(0, W / 2 + x - 190 * k) * Math.min(1, r * 14);
      doors(1 - s); fx.style.clipPath = r > 0 ? `polygon(${c}px 0,100% 0,100% 100%,${c}px 100%)` : "";
      st.innerHTML = road(x, Math.min(1, r * 5)) + draw(1 - seg(t, .14, .6), { ride: x / k }); stage(x, 0, k * mix(.6, 1, s), s);
    }
    raf = requestAnimationFrame(frame);
  };
  frame(t0);
}
fx.addEventListener("click", e => { e.stopPropagation(); if (stop) stop(); });

/* ---------- life on the screen ---------- */
const still = () => S.motion === false || calm.matches;
let calmT = 0, inT = 0;
/* Runs the loops in the header on show, then lets the bike roll to a stop */
function ride(ms = 12000){
  clearTimeout(calmT); if (still()) return;
  const v = document.getElementById(activeView()), h = v && v.querySelector(".jhero"); if (!h) return;
  const loops = h.getAnimations({ subtree: true }).filter(a => a.effect.getTiming().iterations === Infinity);
  loops.forEach(a => { a.playbackRate = 1; a.play(); });
  calmT = setTimeout(() => { let r = 1; const slow = () => { r -= .1; loops.forEach(a => r > .05 ? a.playbackRate = r : a.pause()); if (r > .05) calmT = setTimeout(slow, 130); }; slow(); }, ms);
}
/* Amounts count up. Stops at once if the app writes a new figure meanwhile. */
function countUp(el){
  const full = el.textContent, m = full.match(/^(\D*)([\d,]+)$/); if (!m) return;
  const n = +m[2].replace(/,/g, ""), t0 = performance.now(); let last = full;
  const f = now => { if (el.textContent !== last || !el.isConnected) return; const t = Math.min(1, Math.max(0, now - t0) / 800), k = 1 - Math.pow(1 - t, 3);
    last = t < 1 ? m[1] + Math.round(n * k).toLocaleString("en-IN") : full; el.textContent = last; if (t < 1) requestAnimationFrame(f); };
  requestAnimationFrame(f);
}
function enter(){
  const v = document.getElementById(activeView()); if (!v || still()) return;
  v.querySelectorAll(".qgrid,.tgrid,.blocks,#xp").forEach(g => g.querySelectorAll(".qa,.tile,.blk,.xp-row").forEach((e, i) => e.style.setProperty("--i", Math.min(i, 9))));
  clearTimeout(inT); document.querySelectorAll(".jin").forEach(e => e.classList.remove("jin")); void v.offsetWidth; v.classList.add("jin"); inT = setTimeout(() => v.classList.remove("jin"), 1700);
  v.querySelectorAll(".jbig").forEach(countUp); ride(); watchDial();
}
/* The dial starts when it scrolls into view */
let dialSeen = null;
function watchDial(){
  if (dialSeen) dialSeen.disconnect(); const g = document.querySelector("#homeView .jgauge"); if (!g || still()) return;
  dialSeen = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)){ dialSeen.disconnect(); g.classList.add("jignite"); const c = g.querySelector(".jcount"); if (c) countUp(c); } }, { threshold: .45 }); dialSeen.observe(g);
}
const home = document.getElementById("homeView");
new MutationObserver(() => { if (activeView() === "homeView"){ ride(); watchDial(); } }).observe(home, { childList: true });
/* Scrolling Home rides the bike off to the right */
home.addEventListener("scroll", () => { const b = home.querySelector(".jbike"); if (b && !still()) b.style.translate = Math.min(400, home.scrollTop * 1.5) + "px 0"; }, { passive: true });
/* Tap the bike: it stands up as the robot, looks around, and folds back */
home.addEventListener("click", e => {
  const b = e.target.closest(".jbike"), g = b && b.querySelector(".jsusp"); if (!g || b.dataset.busy) return; b.dataset.busy = 1;
  if (still()){ g.innerHTML = draw(1); setTimeout(() => { g.innerHTML = draw(0); delete b.dataset.busy; }, 1600); return; }
  const t0 = performance.now(), rest = g.innerHTML, f = now => { const t = Math.max(0, now - t0) / 3600; if (!g.isConnected) return;
    if (t >= 1){ g.innerHTML = rest; delete b.dataset.busy; ride(); return; }
    const m = t < .3 ? t / .3 : t > .7 ? (1 - t) / .3 : 1; if (m < 1 || !b.dataset.up){ g.innerHTML = draw(m); if (m === 1) b.dataset.up = 1; else delete b.dataset.up; } requestAnimationFrame(f); };
  requestAnimationFrame(f);
});
home.addEventListener("change", e => { if (e.target.dataset.hdone && !still()){ const r = e.target.closest(".h2-task"); r.classList.add("gone"); r.insertAdjacentHTML("beforeend", A.mini()); } });
/* Home loan: the front wheel in the header rolls with the sliders */
TV.addEventListener("input", e => { if (e.target.type !== "range" || !e.target.closest("#hl")) return; const h = TV.querySelector(".jhero"); if (h) h.querySelectorAll(".jw").forEach(w => { w.style.rotate = e.target.value / e.target.max * 1080 + "deg"; }); });

/* Keep a still copy of the old screen until the doors shut. The app switches screens right away underneath, so nothing waits for the animation. */
function before(){
  if (snap || stop || calm.matches || document.hidden) return;
  if (fxMode() === "off"){ const was = where(); setTimeout(() => { if (where() !== was) enter(); }, 0); return; }
  const v = main.querySelector("section.view.active"); if (!v) return;
  const from = where(), c = v.cloneNode(true), cs = getComputedStyle(v), y = v.scrollTop; snap = c;
  c.className = "jsnap"; c.inert = true; c.style.cssText = `display:${cs.display};flex-direction:column;padding:${cs.padding}`; main.append(c); c.scrollTop = y;
  if (v.id === "chatView"){ const m = c.querySelector("#msgs"); if (m) m.scrollTop = v.querySelector("#msgs").scrollTop; }
  setTimeout(() => {
    const to = where(), drop = () => { c.remove(); if (snap === c) snap = null; };
    if (to === from || stop) return drop();
    play(depth(to) >= depth(from), drop, depth(to) >= 2);
  }, 0);
}
document.addEventListener("click", e => { if (e.target.closest && e.target.closest("nav button, [data-xtab]")) before(); }, true);   // also fires for the app's own .click() calls
const _open = openPanel; openPanel = function(name){ before(); _open(name); };

/* Pop-up forms, such as Add expense, get the transition too */
new MutationObserver(list => {
  if (stop || snap || fxMode() === "off" || calm.matches) return;
  for (const m of list) for (const n of m.addedNodes) if (n.classList && n.classList.contains("xp-sheet")){ n.style.opacity = "0"; play(true, () => { n.style.opacity = ""; }, true); return; }
}).observe(document.body, { childList: true });

window.HunterLook = { dress };
renderHome(); enter();
})();
