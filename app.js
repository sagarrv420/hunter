"use strict";
/* ============ storage ============ */
const LS = {
  get(k, d){ try{ const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }catch{ return d; } },
  set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch{} }
};
const DEFAULTS = {
  mode: "auto",
  order: ["n8n","anythingllm","ollama","groq","gemini","openrouter"],
  n8n: { url: "", key: "", model: "hunter", syncSpends: false },
  anythingllm: { url: "", key: "", model: "hunter-lab" },
  ollama: { url: "", model: "qwen3:4b" },
  groq: { key: "", model: "openai/gpt-oss-120b" },
  gemini: { key: "", model: "gemini-3.8-flash" },
  openrouter: { key: "", model: "" },
  voiceLang: "en-IN", voiceLoop: false, speakChat: false, rate: 1
};
const S = Object.assign(structuredClone(DEFAULTS), LS.get("hunter.settings", {}));
const ALLP = ["n8n","anythingllm","ollama","groq","gemini","openrouter"];
for (const p of ALLP) S[p] = Object.assign({}, DEFAULTS[p], S[p] || {});
if (!S.order.includes("anythingllm")){ S.order.unshift("anythingllm"); LS.set("hunter.settings", S); }
if (!S.order.includes("n8n")){ S.order.unshift("n8n"); LS.set("hunter.settings", S); }
const saveS = () => LS.set("hunter.settings", S);
/* one-tap setup: #setup=<base64 JSON> (the hash never leaves the phone) */
(function importFromHash(){
  const m = location.hash.match(/^#setup=(.+)$/); if (!m) return;
  try{
    const j = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1])))));
    for (const k of Object.keys(j)){ if (S[k] && typeof S[k] === "object" && !Array.isArray(S[k])) Object.assign(S[k], j[k]); else S[k] = j[k]; }
    saveS(); window.__setupDone = Object.keys(j).join(", ");
  }catch(e){ window.__setupDone = "error"; }
  history.replaceState(null, "", location.pathname);
})();

let chat = LS.get("hunter.chat", []);           // {role, content, provider?, ms?, t}
const saveChat = () => LS.set("hunter.chat", chat.slice(-200));
const stats = LS.get("hunter.stats", { days:{}, fall:{}, prov:{} });
const saveStats = () => LS.set("hunter.stats", stats);
const today = () => new Date().toISOString().slice(0,10);

/* ============ helpers ============ */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => s.replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
function toast(t){ const el=$("#toast"); el.textContent=t; el.classList.add("show"); clearTimeout(toast._t); toast._t=setTimeout(()=>el.classList.remove("show"),2200); }
function stripThink(s){ return s.replace(/<think>[\s\S]*?<\/think>/g,"").replace(/<think>[\s\S]*$/,"").trimStart(); }
function md(s){
  s = stripThink(s);
  const parts = s.split(/```/);
  return parts.map((p,i)=>{
    if (i%2){ const nl=p.indexOf("\n"); const code = nl>=0 ? p.slice(nl+1) : p; return "<pre><code>"+esc(code)+"</code></pre>"; }
    let h = esc(p);
    h = h.replace(/`([^`]+)`/g,"<code>$1</code>")
         .replace(/\*\*([^*]+)\*\*/g,"<b>$1</b>")
         .replace(/^#{1,4} (.*)$/gm,"<b>$1</b>")
         .replace(/^\s*[-*] (.*)$/gm,"• $1")
         .replace(/\n/g,"<br>");
    return h;
  }).join("");
}
function plain(s){ return stripThink(s).replace(/```[\s\S]*?```/g," (code shown on screen) ").replace(/[*_#`>|]/g,"").replace(/\s+/g," ").trim(); }
async function withTimeout(promiseFn, ms){
  const ac = new AbortController(); const t = setTimeout(()=>ac.abort(), ms);
  try { return await promiseFn(ac.signal); } finally { clearTimeout(t); }
}

/* ============ providers ============ */
const PROV = {
  n8n: { name:"HUNTER Cloud", n8n:true, ready:()=>!!S.n8n.url && !!S.n8n.key },
  anythingllm: { name:"Laptop (AnythingLLM)", alm:true, laptop:true, ready:()=>!!S.anythingllm.url && !!S.anythingllm.key && !!S.anythingllm.model },
  ollama: { name:"Laptop (Ollama)", laptop:true, ready:()=>!!S.ollama.url && !!S.ollama.model,
    url:()=>S.ollama.url.replace(/\/+$/,"")+"/v1/chat/completions", headers:()=>({}) },
  groq: { name:"Groq", ready:()=>!!S.groq.key && !!S.groq.model,
    url:()=>"https://api.groq.com/openai/v1/chat/completions", headers:()=>({ Authorization:"Bearer "+S.groq.key }) },
  openrouter: { name:"OpenRouter", ready:()=>!!S.openrouter.key && !!S.openrouter.model,
    url:()=>"https://openrouter.ai/api/v1/chat/completions",
    headers:()=>({ Authorization:"Bearer "+S.openrouter.key, "HTTP-Referer":location.origin, "X-Title":"HUNTER" }) },
  gemini: { name:"Gemini", ready:()=>!!S.gemini.key && !!S.gemini.model, gemini:true }
};

let laptopOnline = null, laptopMs = null;
async function pingLaptop(){
  if (!S.ollama.url){ laptopOnline = null; paintStatus(); return false; }
  const t0 = performance.now();
  try{
    const r = await withTimeout(sig => fetch(S.ollama.url.replace(/\/+$/,"")+"/api/tags",{signal:sig}), 3000);
    laptopOnline = r.ok; laptopMs = Math.round(performance.now()-t0);
  }catch{ laptopOnline = false; laptopMs = null; }
  paintStatus(); return laptopOnline;
}

async function streamOpenAI(p, messages, onTok, signal){
  const res = await fetch(PROV[p].url(), { method:"POST", signal,
    headers: Object.assign({ "Content-Type":"application/json" }, PROV[p].headers()),
    body: JSON.stringify({ model: S[p].model, messages, stream: true }) });
  if (!res.ok) throw await apiError(res);
  await readSSE(res, j => { const d = j.choices && j.choices[0] && j.choices[0].delta; if (d && d.content) onTok(d.content); });
}
async function streamGemini(messages, onTok, signal){
  const sys = messages.find(m=>m.role==="system");
  const contents = messages.filter(m=>m.role!=="system").map(m=>({ role: m.role==="assistant"?"model":"user", parts:[{text:m.content}].concat((m.images||[]).map(i=>({ inline_data:{ mime_type:i.mime, data:i.data } }))) }));
  const url = "https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(S.gemini.model)+":streamGenerateContent?alt=sse";
  const res = await fetch(url, { method:"POST", signal,
    headers:{ "Content-Type":"application/json", "x-goog-api-key": S.gemini.key },
    body: JSON.stringify({ systemInstruction: sys ? { parts:[{text:sys.content}] } : undefined, contents }) });
  if (!res.ok) throw await apiError(res);
  await readSSE(res, j => {
    const parts = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts || [];
    for (const pt of parts) if (pt.text && !pt.thought) onTok(pt.text);
  });
}
/* HUNTER Cloud (Cloudflare Worker, repo hunter-cloud): one JSON reply; tasks, notes, reminders and memory live there.
   The setting is still stored as "n8n" so saved addresses and keys keep working. */
const n8nBase = () => S.n8n.url.replace(/\/+$/,"");
async function askN8n(messages, onTok, signal){
  const last = messages.filter(m=>m.role==="user").pop();
  const res = await fetch(n8nBase()+"/hunter-chat", { method:"POST", signal,
    headers:{ "Content-Type":"application/json", "X-Hunter-Key": S.n8n.key, "ngrok-skip-browser-warning": "1" },
    body: JSON.stringify({ message: last.content, sessionId: "hunter-app" }) });
  if (!res.ok) throw await apiError(res);
  const j = await res.json().catch(()=>({}));
  if (!j.reply) throw new Error("HUNTER Cloud gave no reply");
  onTok(String(j.reply));
}
const almBase = () => S.anythingllm.url.replace(/\/+$/,"");
async function streamALM(messages, onTok, signal){
  const last = messages.filter(m=>m.role==="user").pop();
  const sys = messages.find(m=>m.role==="system");
  const res = await fetch(almBase()+"/api/v1/workspace/"+encodeURIComponent(S.anythingllm.model)+"/stream-chat", { method:"POST", signal,
    headers:{ "Content-Type":"application/json", Authorization:"Bearer "+S.anythingllm.key },
    body: JSON.stringify({ message: (sys ? "[Context: "+sys.content+"]\n\n" : "") + last.content, mode:"chat", sessionId:"hunter-mobile" }) });
  if (!res.ok) throw await apiError(res);
  await readSSE(res, j => {
    if (j.error) throw new Error(String(j.error));
    if (j.textResponse && (j.type === "textResponseChunk" || j.type === "textResponse")) onTok(j.textResponse);
  });
}
async function pingALM(){
  try{ const r = await withTimeout(sig => fetch(almBase()+"/api/ping",{signal:sig}), 3000); return r.ok; }catch{ return false; }
}
async function apiError(res){
  const raw = await res.text(); let m = raw;
  try { const j = JSON.parse(raw); const e = Array.isArray(j) ? j[0].error : j.error; if (e) m = (e.message || JSON.stringify(e)) + (e.status ? " ["+e.status+"]" : ""); } catch {}
  return new Error(res.status + " " + m.slice(0,260));
}
async function readSSE(res, onJson){
  const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = "";
  for(;;){
    const { value, done } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream:true });
    let i; while ((i = buf.indexOf("\n")) >= 0){
      const line = buf.slice(0,i).trim(); buf = buf.slice(i+1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim(); if (data === "[DONE]") return;
      let j; try { j = JSON.parse(data); } catch { continue; }
      onJson(j);
    }
  }
}

/* ============ the brain ============ */
function systemPrompt(voice){
  const last = LS.get("hunter.lastActive", 0);
  const away = Date.now() - last > 15*60*1000;
  return [
    "You are HUNTER, a personal AI agent (Jarvis-like) for one owner, an aerospace documentation project manager and aeronautical engineer.",
    away ? "He has just come back after a break: greet him once as \"Hunter\" at the start of this reply."
         : "This is a continuing conversation: you may call him \"H\" occasionally, but do not repeat his name in every reply.",
    "He often mixes English, Hindi, Telugu and Kannada. Understand all of it and reply in clear English unless he asks for another language.",
    "Be practical, direct and accurate. Say so when you are unsure.",
    voice ? "This reply will be spoken aloud: keep it short (1-4 sentences), no markdown, no lists, no code." : "Use short paragraphs; use code blocks only for code.",
    "Current date and time: " + new Date().toString(),
    (typeof extraSystem === "function" ? extraSystem() : "")
  ].join(" ");
}

let busy = false, currentAbort = null;
async function ask(text, opts = {}){
  if (busy || !text.trim()) return null;
  busy = true; $("#sendBtn").disabled = true;
  const sys = systemPrompt(!!opts.voice);
  LS.set("hunter.lastActive", Date.now());
  chat.push({ role:"user", content:text, t:Date.now() }); saveChat(); renderChat();

  const history = [{ role:"system", content:sys }].concat(
    chat.filter(m=>(m.role==="user"||m.role==="assistant") && !m.private).slice(-20).map(m=>({ role:m.role, content:stripThink(m.content) })));

  const lastU = history[history.length-1];
  if (opts.aiText) lastU.content = opts.aiText;
  if (opts.images && opts.images.length) lastU.images = opts.images;
  let order = S.mode === "auto" ? S.order.filter(p => PROV[p] && PROV[p].ready()) : [S.mode];
  if (lastU.images){
    order = PROV.gemini.ready() ? ["gemini"] : [];
    if (!order.length){ note("Photo questions need the Gemini key (Settings → Gemini)."); done(); return null; }
  }
  if (!order.length){ note("No AI is set up yet. Open Settings and add at least one provider."); done(); return null; }

  const msg = { role:"assistant", content:"", t:Date.now() };
  chat.push(msg); const el = renderChat(true);

  for (const p of order){
    if (!PROV[p].ready()){ continue; }
    if (p === "ollama" && S.mode === "auto" && !(await pingLaptop())){ bumpFall(p, "laptop offline"); continue; }
    if (p === "anythingllm" && S.mode === "auto" && !(await pingALM())){ bumpFall(p, "laptop offline"); continue; }
    msg.provider = p; msg.content = ""; paintMsg(el, msg, true);
    const t0 = performance.now();
    try{
      currentAbort = new AbortController();
      const kill = setTimeout(()=>currentAbort.abort(), 90000);
      const onTok = tok => { msg.content += tok; paintMsg(el, msg, true); };
      if (PROV[p].n8n) await askN8n(history, onTok, currentAbort.signal);
      else if (PROV[p].alm) await streamALM(history, onTok, currentAbort.signal);
      else if (PROV[p].gemini) await streamGemini(history, onTok, currentAbort.signal);
      else await streamOpenAI(p, history, onTok, currentAbort.signal);
      clearTimeout(kill);
      if (!stripThink(msg.content).trim()) throw new Error("empty reply");
      msg.ms = Math.round(performance.now()-t0);
      bumpUse(p, msg.ms);
      paintMsg(el, msg, false); saveChat(); done();
      LS.set("hunter.lastActive", Date.now());
      if (!opts.voice && S.speakChat) speak(msg.content);
      return msg.content;
    }catch(e){
      bumpFall(p, String(e.message||e));
      if (S.mode !== "auto") break;
    }
  }
  msg.content = "⚠️ No provider answered. Check Dashboard → AI providers for the error.";
  msg.provider = null; paintMsg(el, msg, false); saveChat(); done(); return null;

  function done(){ busy = false; $("#sendBtn").disabled = false; refreshDash(); }
}
function note(t){ chat.push({ role:"note", content:t, t:Date.now() }); saveChat(); renderChat(); }
function bumpUse(p, ms){
  const d = stats.days[today()] = stats.days[today()] || {}; d[p] = (d[p]||0)+1;
  const pr = stats.prov[p] = stats.prov[p] || {}; pr.ms = ms; pr.ok = Date.now(); pr.err = null;
  saveStats();
}
function bumpFall(p, err){
  stats.fall[today()] = (stats.fall[today()]||0)+1;
  const pr = stats.prov[p] = stats.prov[p] || {}; pr.err = err.slice(0,140); pr.errT = Date.now();
  saveStats();
}

/* ============ chat UI ============ */
function renderChat(returnLast){
  const box = $("#msgs"); box.innerHTML = "";
  if (!chat.length){
    box.innerHTML = '<div class="empty"><b>HUNTER is ready.</b>Type or tap the mic. Mix English, Hindi, Telugu or Kannada — replies come back in English.</div>';
    return null;
  }
  let lastEl = null;
  for (const m of chat){ const el = document.createElement("div"); box.appendChild(el); paintMsg(el, m, false); lastEl = el; }
  box.scrollTop = box.scrollHeight;
  return returnLast ? lastEl : null;
}
function paintMsg(el, m, streaming){
  el.className = "msg " + m.role;
  if (m.role === "phone"){ el.className = "msg assistant"; el.innerHTML = (m.html || "") + '<div class="meta">📱 on this phone · private</div>'; return; }
  if (m.role === "user" || m.role === "note"){ el.innerHTML = esc(m.content).replace(/\n/g,"<br>"); return; }
  const body = m.content ? md(m.content) : '<span class="typing"><i></i><i></i><i></i></span>';
  const who = m.provider ? PROV[m.provider].name : "";
  const meta = streaming ? (who ? '<div class="meta">'+esc(who)+' · typing…</div>' : "")
    : '<div class="meta">'+esc(who)+(m.ms?' · '+(m.ms/1000).toFixed(1)+'s':'')+
      ' <button data-copy>copy</button> <button data-say>speak</button> <button data-note>save note</button></div>';
  el.innerHTML = body + meta;
  const c = el.querySelector("[data-copy]"); if (c) c.onclick = () => { navigator.clipboard.writeText(stripThink(m.content)); toast("Copied"); };
  const s = el.querySelector("[data-say]"); if (s) s.onclick = () => speak(m.content);
  const n = el.querySelector("[data-note]"); if (n) n.onclick = () => { if (window.saveNote) window.saveNote(stripThink(m.content)); };
  const box = $("#msgs"); box.scrollTop = box.scrollHeight;
}
const input = $("#input");
input.addEventListener("input", () => { input.style.height="auto"; input.style.height=Math.min(input.scrollHeight,120)+"px"; });
input.addEventListener("keydown", e => { if (e.key==="Enter" && !e.shiftKey && !matchMedia("(pointer:coarse)").matches){ e.preventDefault(); send(); } });
$("#sendBtn").onclick = send;
async function send(){
  const t = input.value; const att = window.peekAttachment ? window.peekAttachment() : null;
  if (!t.trim() && !att) return;
  input.value=""; input.style.height="auto";
  if (!att && window.hunterIntercept && await window.hunterIntercept(t)) return;
  if (att){ window.clearAttachment(); return ask((att.label+" "+t).trim(), { aiText: att.aiText ? att.aiText(t) : undefined, images: att.images }); }
  ask(t);
}

/* ============ voice ============ */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function listenOnce(lang, onInterim){
  return new Promise((resolve, reject) => {
    if (!SR) return reject(new Error("Speech recognition not supported in this browser. Use Chrome on Android."));
    const r = new SR(); r.lang = lang; r.interimResults = true; r.maxAlternatives = 1; r.continuous = false;
    let finalText = "";
    r.onresult = e => {
      let interim = "";
      for (let i=e.resultIndex;i<e.results.length;i++){
        if (e.results[i].isFinal) finalText += e.results[i][0].transcript; else interim += e.results[i][0].transcript;
      }
      onInterim && onInterim(finalText + interim);
    };
    r.onerror = e => reject(new Error(e.error));
    r.onend = () => resolve(finalText.trim());
    listenOnce.current = r; r.start();
  });
}
function speak(text){
  return new Promise(resolve => {
    if (!("speechSynthesis" in window)) return resolve();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(plain(text));
    const voices = speechSynthesis.getVoices();
    const v = voices.find(v=>v.lang===S.voiceLang) || voices.find(v=>v.lang==="en-IN") || voices.find(v=>v.lang.startsWith("en"));
    if (v){ u.voice = v; u.lang = v.lang; }
    u.rate = S.rate || 1;
    u.onend = u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}
if (window.speechSynthesis) speechSynthesis.getVoices();

let voiceOn = false;
const orb = $("#orb");
function orbState(s, label){ orb.className = s; window.__scope = s || "idle"; const f = document.getElementById("fab"); if (f) f.classList.toggle("live", !!s); $("#vState").textContent = label; }
orb.onclick = async () => {
  if (voiceOn){ voiceOn = false; try{ listenOnce.current && listenOnce.current.abort(); }catch{} if (window.speechSynthesis) speechSynthesis.cancel(); if (currentAbort) currentAbort.abort(); orbState("", "Stopped. Tap to talk again."); return; }
  voiceOn = true; voiceLoop();
};
async function voiceLoop(){
  while (voiceOn){
    orbState("listening", "Listening…"); $("#vHeard").textContent = "";
    let heard = "";
    try { heard = await listenOnce(S.voiceLang, t => $("#vHeard").textContent = t); }
    catch(e){ orbState("", e.message === "no-speech" ? "Didn't catch that. Tap to try again." : "Mic error: "+e.message); voiceOn = false; return; }
    if (!voiceOn) return;
    if (!heard){ orbState("", "Didn't catch that. Tap to try again."); voiceOn = false; return; }
    $("#vHeard").textContent = heard;
    orbState("thinking", "Thinking…"); $("#vReply").textContent = "";
    if (window.hunterIntercept && await window.hunterIntercept(heard, true)){ if (!S.voiceLoop){ voiceOn=false; orbState("", "Done. Tap to talk again."); return; } continue; }
    const reply = await ask(heard, { voice:true });
    if (!voiceOn) return;
    if (!reply){ orbState("", "No AI answered. Check Dashboard."); voiceOn = false; return; }
    $("#vReply").textContent = plain(reply);
    orbState("speaking", "Speaking…");
    await speak(reply);
    if (!S.voiceLoop){ voiceOn = false; orbState("", "Tap the robot to talk again"); return; }
  }
}
$("#dictBtn").onclick = async () => {
  const b = $("#dictBtn");
  if (b.classList.contains("live")){ try{ listenOnce.current.stop(); }catch{} return; }
  b.classList.add("live");
  const before = input.value ? input.value.trimEnd()+" " : "";
  try { const t = await listenOnce(S.voiceLang, t => input.value = before + t); input.value = before + t; }
  catch(e){ toast("Mic: "+e.message); }
  b.classList.remove("live"); input.focus();
};

/* ============ dashboard ============ */
function paintStatus(){
  const d = $("#laptopDot");
  d.className = "dot " + (laptopOnline === true ? "ok" : laptopOnline === false ? "bad" : "");
  $("#modeText").textContent = S.mode === "auto" ? "Auto" : PROV[S.mode].name;
  $("#dLaptop").textContent = laptopOnline === true ? "Online" : laptopOnline === false ? "Offline" : "Not set";
  $("#dLaptop").style.color = laptopOnline === true ? "var(--ok)" : laptopOnline === false ? "var(--bad)" : "var(--muted)";
  $("#dLaptopSub").textContent = laptopOnline ? (S.ollama.model+" · "+laptopMs+" ms") : (S.ollama.url ? "Cloud will take over" : "Add address in Settings");
}
function refreshDash(){
  const d = stats.days[today()] || {};
  $("#dToday").textContent = Object.values(d).reduce((a,b)=>a+b,0);
  $("#dFall").textContent = stats.fall[today()] || 0;
  $("#dMode").textContent = S.mode === "auto" ? "Auto" : PROV[S.mode].name;
  $("#dModeSub").textContent = S.mode === "auto" ? S.order.map(p=>PROV[p]?PROV[p].name:p).join(" → ") : "manual";
  $("#dProv").innerHTML = ALLP.map(p=>{
    const pr = stats.prov[p] || {}; const ready = PROV[p].ready();
    const recentErr = pr.err && (!pr.ok || pr.errT > pr.ok);
    const cls = !ready ? "" : recentErr ? "bad" : pr.ok ? "ok" : "warn";
    const sub = !ready ? "not set up" : recentErr ? "last error: "+esc(pr.err) : pr.ok ? "OK · "+(pr.ms/1000).toFixed(1)+"s last reply" : "set up, not used yet";
    return '<div class="p"><span class="dot '+cls+'"></span><div class="n">'+PROV[p].name+
      '<div class="sub">'+esc(S[p].model||"no model")+' — '+sub+'</div></div><b>'+(d[p]||0)+'</b>'+
      '<button class="pe" data-pedit="'+p+'" aria-label="Edit '+PROV[p].name+'"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button></div>';
  }).join("");
  $$("[data-pedit]").forEach(b => b.onclick = () => editProvider(b.dataset.pedit));
  const days = []; for (let i=6;i>=0;i--){ const t = new Date(Date.now()-i*864e5).toISOString().slice(0,10); const v = stats.days[t]||{}; days.push([t, Object.values(v).reduce((a,b)=>a+b,0)]); }
  const max = Math.max(1, ...days.map(x=>x[1]));
  $("#dWeek").innerHTML = days.map(([t,n])=>{
    const lab = new Date(t+"T12:00:00").toLocaleDateString(undefined,{weekday:"short"});
    return '<div style="display:flex;align-items:center;gap:8px;margin:4px 0"><span class="sub" style="width:34px">'+lab+
      '</span><div class="bar" style="flex:1;margin:0"><i style="width:'+(n/max*100)+'%"></i></div><span class="sub" style="width:22px;text-align:right">'+n+'</span></div>';
  }).join("");
  paintStatus();
}
$("#dRefresh").onclick = async () => {
  await pingLaptop();
  for (const p of ["n8n","anythingllm","groq","gemini","openrouter"]) if (PROV[p].ready()) await testProvider(p, null);
  refreshDash(); toast("Checked");
};

/* ============ settings ============ */
function bindSettings(){
  $("#sMode").value = S.mode;
  $("#sMode").onchange = e => { S.mode = e.target.value; saveS(); refreshDash(); };
  const orderText = () => S.order.map(p=>p==="n8n"?"cloud":p).join(",");   // "cloud" is shown, "n8n" is stored
  $("#sOrder").value = orderText();
  $("#sOrder").onchange = e => { const o = e.target.value.split(",").map(x=>x.trim().toLowerCase()).map(x=>x==="cloud"?"n8n":x).filter(x=>PROV[x]); if (o.length){ S.order = o; saveS(); refreshDash(); } else e.target.value = orderText(); };
  $$("[data-p]").forEach(card => {
    const p = card.dataset.p;
    card.querySelectorAll("[data-k]").forEach(inp => {
      inp.value = S[p][inp.dataset.k] || "";
      inp.onchange = () => { inp.value = inp.dataset.k === "key" ? inp.value.replace(/\s+/g,"") : inp.value.trim(); S[p][inp.dataset.k] = inp.value; saveS(); refreshDash(); if (p==="ollama") pingLaptop(); };
    });
    card.querySelector('[data-act="test"]').onclick = () => testProvider(p, card.querySelector(".res"));
    card.querySelector('[data-act="models"]').onclick = () => fetchModels(p, card.querySelector(".res"));
  });
  const ss = $("#sSyncSpends"); if (ss){ ss.checked = !!S.n8n.syncSpends; ss.onchange = e => { S.n8n.syncSpends = e.target.checked; saveS(); toast(e.target.checked ? "Spends will copy to HUNTER Cloud" : "Spends stay on this phone"); }; }
  $("#vLang").value = S.voiceLang; $("#vLang").onchange = e => { S.voiceLang = e.target.value; saveS(); };
  $("#vLoop").checked = S.voiceLoop; $("#vLoop").onchange = e => { S.voiceLoop = e.target.checked; saveS(); };
  $("#sSpeakChat").checked = S.speakChat; $("#sSpeakChat").onchange = e => { S.speakChat = e.target.checked; saveS(); };
  $("#sRate").value = S.rate; $("#sRate").onchange = e => { S.rate = +e.target.value; saveS(); };
  $("#sClear").onclick = () => { if (confirm("Clear all chat messages on this phone?")){ chat = []; saveChat(); renderChat(); toast("Chat cleared"); } };
  $("#sExport").onclick = () => makeBackup().catch(e => bkSay("✗ " + e.message, false));
  $("#sImport").onclick = () => { if (bkPass(true)) $("#sFile").click(); };
  $("#sFile").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) restoreBackup(f).catch(err => bkSay("✗ " + err.message, false)); };
}

/* ============ encrypted backup (AES-GCM 256, key from passphrase via PBKDF2-SHA256) ============ */
const BK_ITER = 310000;
const b64e = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function bkSay(t, ok){ const r = $("#bkRes"); if (r){ r.textContent = t; r.style.color = ok ? "var(--ok)" : "var(--bad)"; } }
function bkPass(restoring){
  const p = $("#bkPass").value;
  if (p.length < 8){ bkSay(restoring ? "Type the backup's passphrase above first." : "Choose a passphrase of at least 8 characters above.", false); $("#bkPass").focus(); return null; }
  return p;
}
async function bkKey(pass, salt, iter){
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
function collectData(){
  const data = {};
  for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (k && k.startsWith("hunter.")) data[k] = localStorage.getItem(k); }
  // phone results (OTP, SMS, contacts…) never leave the phone, not even in a backup
  if (data["hunter.chat"]) try { data["hunter.chat"] = JSON.stringify(JSON.parse(data["hunter.chat"]).filter(m => !m.private)); } catch {}
  delete data["hunter.save"];   // so do the income and savings goal in Expenses
  delete data["hunter.loan"];   // take-home pay and expenses typed into the home loan calculator stay on this phone
  return data;
}
async function makeBackup(){
  const pass = bkPass(false); if (!pass) return;
  bkSay("Locking your backup…", true);
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = collectData();
  if (window.HunterExpenses) data["hunter.exp.db"] = JSON.stringify(await HunterExpenses.dump());   // expenses + receipts
  delete data["hunter.sync"];                                    // that copy is locked to this phone's Keystore…
  if (window.HunterSync){ const p = await HunterSync.portable().catch(() => null); if (p) data["hunter.sync.portable"] = JSON.stringify(p); }   // …this one works anywhere
  const plain = new TextEncoder().encode(JSON.stringify({ app: "HUNTER", made: Date.now(), data }));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await bkKey(pass, salt, BK_ITER), plain));
  const file = JSON.stringify({ hunterBackup: 1, kdf: "PBKDF2-SHA256", iter: BK_ITER, salt: b64e(salt), iv: b64e(iv), data: b64e(ct) });
  const name = "hunter-backup-" + new Date().toISOString().slice(0, 10) + ".hunter";
  await downloadBlob(new Blob([file], { type: "application/octet-stream" }), name);
  $("#bkPass").value = "";
  LS.set("hunter.lastBackup", Date.now());
  bkSay("✓ Backup saved as " + name + ". Keep the passphrase safe: without it the file can't be opened.", true);
}
async function restoreBackup(f){
  const pass = bkPass(true); if (!pass) return;
  let j; try { j = JSON.parse(await f.text()); } catch { throw new Error("That isn't a HUNTER backup file."); }
  let data;
  if (j && j.hunterBackup === 1){
    bkSay("Unlocking…", true);
    try {
      const key = await bkKey(pass, b64d(j.salt), +j.iter || BK_ITER);
      const out = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(j.iv) }, key, b64d(j.data))));
      data = out.data;
    } catch { throw new Error("Wrong passphrase, or the file is damaged."); }
  } else if (j && typeof j === "object" && (j.groq || j.anythingllm || j.order)){
    data = { "hunter.settings": JSON.stringify(Object.assign({}, S, j)) };   // old plain settings export
  } else throw new Error("That isn't a HUNTER backup file.");
  if (!data || typeof data !== "object") throw new Error("Backup is empty.");
  const keys = Object.keys(data).filter(k => k.startsWith("hunter.") && typeof data[k] === "string");
  if (!confirm("Restore " + keys.length + " items from this backup? It replaces the same items on this phone.")) { bkSay("Restore cancelled.", false); return; }
  for (const k of keys){
    if (k === "hunter.exp.db"){ if (window.HunterExpenses) await HunterExpenses.load(JSON.parse(data[k])); continue; }
    if (k === "hunter.sync.portable"){ if (window.HunterSync) await HunterSync.adopt(JSON.parse(data[k])); continue; }
    if (k === "hunter.sync") continue;
    localStorage.setItem(k, data[k]);
  }
  $("#bkPass").value = "";
  toast("Backup restored ✓"); setTimeout(() => location.reload(), 700);
}
async function testProvider(p, resEl){
  const say = (t, ok) => { if (resEl){ resEl.textContent = t; resEl.style.color = ok ? "var(--ok)" : "var(--bad)"; } };
  if (!PROV[p].ready()){ say("Fill in the fields first.", false); return; }
  say("Testing…", true); if (resEl) resEl.style.color = "var(--muted)";
  const t0 = performance.now(); let out = "";
  try{
    const msgs = [{role:"system",content:"Reply with one short word."},{role:"user",content:"Say ready."}];
    await withTimeout(sig => PROV[p].n8n ? askN8n(msgs, t=>out+=t, sig) : PROV[p].alm ? streamALM(msgs, t=>out+=t, sig) : PROV[p].gemini ? streamGemini(msgs, t=>out+=t, sig) : streamOpenAI(p, msgs, t=>out+=t, sig), 30000);
    const ms = Math.round(performance.now()-t0);
    const pr = stats.prov[p] = stats.prov[p] || {}; pr.ok = Date.now(); pr.ms = ms; pr.err = null; saveStats();
    say("✓ Works ("+(ms/1000).toFixed(1)+"s): "+stripThink(out).slice(0,40), true);
    if (p === "ollama"){ laptopOnline = true; laptopMs = ms; }
  }catch(e){
    const msg = e.name === "AbortError" ? "timed out" : (e.message||String(e));
    bumpFall(p, msg); say("✗ "+msg+(msg.includes("Failed to fetch") && p==="ollama" ? " — is the laptop on, Tailscale connected, and OLLAMA_ORIGINS set?" : ""), false);
    if (p === "ollama") laptopOnline = false;
  }
  refreshDash();
}
async function fetchModels(p, resEl){
  resEl.style.color = "var(--muted)"; resEl.textContent = "Loading models…";
  try{
    let ids = [];
    if (p === "n8n"){ ids = ["hunter"]; }
    if (p === "anythingllm"){ const r = await fetch(almBase()+"/api/v1/workspaces",{headers:{Authorization:"Bearer "+S.anythingllm.key}}); if (!r.ok) throw await apiError(r); const j = await r.json(); ids = j.workspaces.map(w=>w.slug); }
    if (p === "ollama"){ const j = await (await fetch(S.ollama.url.replace(/\/+$/,"")+"/api/tags")).json(); ids = j.models.map(m=>m.name); }
    if (p === "groq"){ const j = await (await fetch("https://api.groq.com/openai/v1/models",{headers:{Authorization:"Bearer "+S.groq.key}})).json(); ids = j.data.map(m=>m.id); }
    if (p === "openrouter"){ const j = await (await fetch("https://openrouter.ai/api/v1/models")).json(); ids = j.data.filter(m=>m.id.endsWith(":free")).map(m=>m.id); }
    if (p === "gemini"){ const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200",{headers:{"x-goog-api-key":S.gemini.key}}); if (!r.ok) throw await apiError(r); const j = await r.json();
      ids = j.models.filter(m=>(m.supportedGenerationMethods||[]).includes("generateContent")).map(m=>m.name.replace(/^models\//,"")); }
    ids.sort();
    $("#"+p+"-models").innerHTML = ids.map(i=>'<option value="'+esc(i)+'">').join("");
    resEl.style.color = "var(--ok)"; resEl.textContent = ids.length+(p==="anythingllm"?" workspaces":" models")+" found — tap the box above to pick one.";
  }catch(e){ resEl.style.color = "var(--bad)"; resEl.textContent = "✗ Couldn't load models: "+(e.message||e); }
}

/* ============ edit an AI provider from the Dashboard (fingerprint / PIN first) ============ */
let keysUnlockedAt = 0;
const PFIELDS = {
  n8n: [["url","HUNTER Cloud address","https://hunter-cloud.your-name.workers.dev/webhook"],["key","HUNTER key","the HUNTER_KEY you saved in Cloudflare"]],
  anythingllm: [["url","Tailscale HTTPS address (port 8443)","https://your-laptop.tailxxxx.ts.net:8443"],["key","API key","AnythingLLM → Settings → Developer API"],["model","Workspace","hunter-lab"]],
  ollama: [["url","Laptop address","http://your-laptop:11434"],["model","Model","qwen3:4b"]],
  groq: [["key","API key","from console.groq.com/keys"],["model","Model","openai/gpt-oss-120b"]],
  gemini: [["key","API key","from aistudio.google.com/apikey"],["model","Model","gemini-3.8-flash"]],
  openrouter: [["key","API key","from openrouter.ai/keys"],["model","Model","tap Fetch models"]]
};
async function editProvider(p){
  if (!PROV[p] || !PFIELDS[p]) return;
  const native = typeof NATIVE !== "undefined" && NATIVE;
  if (native && Date.now() - keysUnlockedAt > 120000){
    try { await hp("confirmUser", { title: "Edit AI keys" }); keysUnlockedAt = Date.now(); }
    catch (e) { toast(e.message === "cancelled" ? "Not unlocked. Keys unchanged." : "Couldn't check it's you: " + e.message); return; }
  }
  const old = Object.assign({}, S[p]);
  const tail = k => k && k.length > 4 ? "••••" + k.slice(-4) : "";
  const d = document.createElement("div"); d.className = "xp-sheet"; d.setAttribute("role","dialog"); d.setAttribute("aria-label","Edit " + PROV[p].name);
  d.innerHTML = `<div><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">${esc(PROV[p].name)}</h3><button class="chipb" data-x aria-label="Close">✕</button></div>
    ${PFIELDS[p].map(([k, lab, ph]) => `<label for="pk_${k}">${esc(lab)}</label>` + (k === "key"
      ? `<div class="pk-row"><input id="pk_${k}" data-f="key" type="password" autocomplete="off" spellcheck="false" placeholder="${S[p].key ? "Saved key " + tail(S[p].key) + ". Paste a new one to replace it" : esc(ph)}"><button class="chipb" data-show aria-label="Show key">Show</button></div>`
      : `<input id="pk_${k}" data-f="${k}" ${k === "model" ? `list="${p}-models"` : ""} autocomplete="off" spellcheck="false" placeholder="${esc(ph)}" value="${esc(S[p][k] || "")}">`)).join("")}
    <div class="inline" style="margin-top:12px"><button class="btn" data-fetch>${p === "anythingllm" ? "Fetch workspaces" : "Fetch models"}</button><button class="btn" data-test>Test</button></div>
    <div class="res" data-res style="min-height:20px;margin-top:6px"></div>
    <div class="inline" style="margin-top:8px"><button class="btn primary" data-save>Save</button><button class="btn" data-x>Cancel</button>${S[p].key || S[p].url ? '<button class="btn danger" data-clear>Remove</button>' : ""}</div></div>`;
  document.body.appendChild(d);
  const res = d.querySelector("[data-res]");
  const apply = () => { d.querySelectorAll("[data-f]").forEach(i => { const k = i.dataset.f, v = k === "key" ? i.value.replace(/\s+/g, "") : i.value.trim(); if (k === "key" && !v) return; S[p][k] = v; }); };
  const close = keep => { if (!keep){ S[p] = old; saveS(); } d.remove(); refreshDash(); };
  d.querySelectorAll("[data-x]").forEach(b => b.onclick = () => close(false));
  d.onclick = ev => { if (ev.target === d) close(false); };
  const sh = d.querySelector("[data-show]"); if (sh) sh.onclick = () => { const i = d.querySelector('[data-f="key"]'); const on = i.type === "password"; i.type = on ? "text" : "password"; sh.textContent = on ? "Hide" : "Show"; };
  d.querySelector("[data-fetch]").onclick = () => { apply(); fetchModels(p, res); };
  d.querySelector("[data-test]").onclick = () => { apply(); testProvider(p, res); };
  d.querySelector("[data-save]").onclick = () => {
    apply(); saveS();
    PFIELDS[p].forEach(([k]) => { const i = document.querySelector(`#setView [data-p="${p}"] [data-k="${k}"]`); if (i) i.value = S[p][k] || ""; });
    if (p === "ollama") pingLaptop();
    close(true); toast(PROV[p].name + " saved");
  };
  const cl = d.querySelector("[data-clear]"); if (cl) cl.onclick = () => {
    if (!confirm("Remove the saved " + PROV[p].name + " details from this phone?")) return;
    PFIELDS[p].forEach(([k]) => { if (k !== "model") S[p][k] = ""; }); saveS();
    PFIELDS[p].forEach(([k]) => { const i = document.querySelector(`#setView [data-p="${p}"] [data-k="${k}"]`); if (i) i.value = S[p][k] || ""; });
    close(true); toast(PROV[p].name + " removed");
  };
}

/* ============ navigation & boot ============ */
$$("nav button").forEach(b => b.onclick = () => {
  $$("nav button").forEach(x=>x.classList.toggle("active", x===b));
  $$("section.view").forEach(v=>v.classList.toggle("active", v.id===b.dataset.v));
  if (b.dataset.v === "dashView"){ refreshDash(); pingLaptop(); }
});
$("#modeChip").onclick = () => $('nav button[data-v="setView"]').click();
bindSettings(); renderChat(); refreshDash(); pingLaptop();
if (window.__setupDone) setTimeout(()=>toast(window.__setupDone==="error" ? "Setup link was invalid" : "Setup imported ✓ ("+window.__setupDone+")"), 400);
setInterval(pingLaptop, 60000);
if ("serviceWorker" in navigator && location.hostname !== "appassets.androidplatform.net") navigator.serviceWorker.register("sw.js").catch(()=>{});
