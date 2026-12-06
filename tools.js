/* HUNTER tools: attachments, memory & notes, tasks & reminders, work tools, image studio.
   Loaded after the main script; uses its globals (S, saveS, LS, PROV, ask, toast, esc, $, $$, stripThink, md). */
"use strict";

/* ---------- small helpers ---------- */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const loadScript = (src) => new Promise((res, rej) => {
  if (document.querySelector('script[src="' + src + '"]')) return res();
  const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("Could not load " + src)); document.head.appendChild(s);
});
const XLSX_SRC = "vendor/xlsx-0.20.3.full.min.js";  // self-hosted copy, checked against the official file
const PDF_SRC = "vendor/pdf-3.11.174.min.js";
const PDF_WORKER = "vendor/pdf-3.11.174.worker.min.js";
function pickFile(accept, capture){
  return new Promise(res => {
    const i = document.createElement("input"); i.type = "file"; i.accept = accept; if (capture) i.capture = capture;
    i.onchange = () => res(i.files[0] || null); i.click();
  });
}
function downloadBlob(blob, name){
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function shareOrDownload(blob, name){
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch {} }
  downloadBlob(blob, name);
}
/* one-shot AI call (cloud first, for reliable JSON answers) */
async function aiComplete(prompt, system){
  const order = ["groq", "gemini", "openrouter", "anythingllm", "ollama"].filter(p => PROV[p] && PROV[p].ready());
  const msgs = [{ role: "system", content: system || "You are a precise assistant." }, { role: "user", content: prompt }];
  for (const p of order){
    let out = "";
    try{
      await withTimeout(sig => PROV[p].alm ? streamALM(msgs, t => out += t, sig) : PROV[p].gemini ? streamGemini(msgs, t => out += t, sig) : streamOpenAI(p, msgs, t => out += t, sig), 45000);
      out = stripThink(out).trim(); if (out) return out;
    }catch{}
  }
  throw new Error("No AI provider answered");
}
function imageToJpegB64(src, max = 1280){
  // src: Blob/File or HTMLImageElement/Canvas. Returns {mime, data(base64), url}
  return new Promise(async (res, rej) => {
    try{
      let el = src;
      if (src instanceof Blob){ el = await createImageBitmap(src); }
      const w = el.width, h = el.height, k = Math.min(1, max / Math.max(w, h));
      const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
      c.getContext("2d").drawImage(el, 0, 0, c.width, c.height);
      const url = c.toDataURL("image/jpeg", 0.85);
      res({ mime: "image/jpeg", data: url.split(",")[1], url });
    }catch(e){ rej(e); }
  });
}

/* ---------- styles for tools ---------- */
document.head.insertAdjacentHTML("beforeend", `<style>
nav button{font-size:11px}
.tgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.tile{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:14px;text-align:left;color:var(--text);font:inherit}
.tile b{display:block;font-size:15px;margin:6px 0 2px}.tile span{font-size:12px;color:var(--muted)}
.tile i{font-style:normal;font-size:22px}
.back{background:none;border:0;color:var(--accent);font:inherit;padding:0 0 10px}
.panel h2{margin:0 0 10px;font-size:18px}
textarea.box{width:100%;min-height:80px;background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:10px;padding:10px;font:inherit;resize:vertical}
.list .it{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--line)}
.list .it:first-child{border-top:0}.list .it .tx{flex:1;white-space:pre-wrap;word-break:break-word}
.list .it .sm{font-size:11px;color:var(--muted)}
.x{background:none;border:0;color:var(--muted);font-size:16px;padding:0 4px}
.chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.chipb{background:var(--panel2);border:1px solid var(--line);color:var(--text);border-radius:99px;padding:6px 12px;font:inherit;font-size:13px}
.chipb.on{background:linear-gradient(135deg,var(--accent),var(--accent2));color:#04111a;border:0}
#edCanvas{max-width:100%;border-radius:10px;background:#000;display:block;margin:10px auto}
.slider{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--muted)}.slider input{flex:1}
.genimg{width:100%;border-radius:10px;margin-top:10px;background:var(--panel2);min-height:60px}
.frames{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px}.frames img{width:100%;border-radius:6px}
.attbar{display:none;align-items:center;gap:8px;padding:6px 10px;background:var(--panel2);border-top:1px solid var(--line);font-size:13px}
.attbar img{height:40px;border-radius:6px}.attbar span{flex:1}
table.mini{border-collapse:collapse;font-size:12px;width:100%}table.mini td,table.mini th{border:1px solid var(--line);padding:4px 6px;text-align:left}
</style>`);

/* ======================================================================
   1) ATTACHMENTS in chat: photo (camera/gallery), PDF, Excel/CSV
   ====================================================================== */
let attachment = null;
const attbar = document.createElement("div"); attbar.className = "attbar";
document.querySelector(".composer").before(attbar);
function setAttachment(a){
  attachment = a;
  if (!a){ attbar.style.display = "none"; attbar.innerHTML = ""; return; }
  attbar.style.display = "flex";
  attbar.innerHTML = (a.thumb ? '<img src="' + a.thumb + '">' : "📄") + "<span>" + esc(a.name) + " — type your question and send</span><button class='x'>✕</button>";
  attbar.querySelector(".x").onclick = () => setAttachment(null);
}
window.peekAttachment = () => attachment;
window.clearAttachment = () => setAttachment(null);

async function readPdfText(file){
  await loadScript(PDF_SRC); pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER;
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;   // isEvalSupported off: blocks CVE-2024-4367 (code in a booby-trapped PDF), security check 2026-12-06
  let out = "";
  for (let i = 1; i <= Math.min(pdf.numPages, 40); i++){
    const pg = await pdf.getPage(i); const tc = await pg.getTextContent();
    out += "\n[Page " + i + "]\n" + tc.items.map(x => x.str).join(" ");
    if (out.length > 30000) break;
  }
  return { text: out, pages: pdf.numPages };
}
async function readSheetText(file){
  await loadScript(XLSX_SRC);
  const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
  let out = "";
  for (const n of wb.SheetNames.slice(0, 5)){
    const csv = XLSX.utils.sheet_to_csv(wb.Sheets[n], { blankrows: false });
    out += "\n[Sheet: " + n + "]\n" + csv.split("\n").slice(0, 300).join("\n");
    if (out.length > 30000) break;
  }
  return { text: out, sheets: wb.SheetNames.length };
}
async function attachFile(file){
  if (!file) return;
  try{
    const name = file.name || "file";
    if (file.type.startsWith("image/")){
      const img = await imageToJpegB64(file);
      setAttachment({ name, thumb: img.url, label: "📷 " + name, images: [img] });
    } else if (/pdf$/i.test(file.type) || /\.pdf$/i.test(name)){
      toast("Reading PDF…"); const r = await readPdfText(file);
      setAttachment({ name: name + " (" + r.pages + " pages)", label: "📄 " + name,
        aiText: q => "The owner attached a PDF named \"" + name + "\". Its text (may be truncated):\n---\n" + r.text.slice(0, 30000) + "\n---\nRequest: " + (q || "Summarise this document clearly with key points.") });
    } else if (/\.(xlsx|xlsm|xls|csv)$/i.test(name)){
      toast("Reading spreadsheet…"); const r = await readSheetText(file);
      setAttachment({ name, label: "📊 " + name,
        aiText: q => "The owner attached a spreadsheet \"" + name + "\" (" + r.sheets + " sheets). CSV preview (may be truncated):\n---\n" + r.text.slice(0, 30000) + "\n---\nRequest: " + (q || "Explain this data: columns, data quality issues, and 3 useful insights.") });
    } else if (file.type.startsWith("text/") || /\.(txt|md|json)$/i.test(name)){
      const t = await file.text();
      setAttachment({ name, label: "📄 " + name, aiText: q => "Attached file \"" + name + "\":\n---\n" + t.slice(0, 30000) + "\n---\nRequest: " + (q || "Summarise this.") });
    } else toast("This file type isn't supported yet");
  }catch(e){ toast("Couldn't read file: " + e.message); }
}
$("#attachBtn").onclick = () => {
  const menu = [["📷 Camera", "image/*", "environment"], ["🖼 Gallery / photo", "image/*", null], ["📄 PDF / Excel / text", ".pdf,.xlsx,.xls,.xlsm,.csv,.txt,.md,.json", null]];
  sheet("Attach", menu.map(([l, a, c]) => [l, async () => attachFile(await pickFile(a, c))]));
};
/* simple bottom action sheet */
function sheet(title, items){
  const wrap = document.createElement("div");
  wrap.style.cssText = "position:fixed;inset:0;background:#0008;z-index:20;display:flex;align-items:flex-end";
  wrap.innerHTML = '<div style="width:100%;background:var(--panel);border-top-left-radius:16px;border-top-right-radius:16px;padding:14px 14px calc(14px + env(safe-area-inset-bottom))"><div class="sub" style="margin-bottom:8px">' + esc(title) + "</div></div>";
  const box = wrap.firstChild;
  items.forEach(([label, fn]) => { const b = document.createElement("button"); b.className = "btn"; b.style.cssText = "width:100%;margin:4px 0;text-align:left;padding:12px"; b.textContent = label; b.onclick = () => { wrap.remove(); fn(); }; box.appendChild(b); });
  wrap.onclick = e => { if (e.target === wrap) wrap.remove(); };
  document.body.appendChild(wrap);
}

/* ======================================================================
   2) MEMORY & NOTES
   ====================================================================== */
let memory = LS.get("hunter.memory", []);   // {id,text,t}
let notes = LS.get("hunter.notes", []);     // {id,text,t}
const saveMem = () => LS.set("hunter.memory", memory);
const saveNotes = () => LS.set("hunter.notes", notes);
window.saveNote = (text) => { notes.unshift({ id: uid(), text, t: Date.now() }); saveNotes(); toast("Saved to Notes"); };

/* work mode instructions (used by extraSystem) */
const WORK_MODES = {
  vba: "WORK MODE: Excel VBA macro writer. Ask at most one clarifying question if essential. Output a complete, commented VBA module in one ```vb code block, then short steps: Alt+F11 → Insert Module → paste → run (F5). Use Option Explicit, error handling, and avoid Select/Activate.",
  dax: "WORK MODE: Power BI DAX helper. Give DAX measures in ```dax code blocks with the measure name, explain filter context in 1-2 lines, prefer variables (VAR/RETURN), DIVIDE() over '/', and suggest the best visual for the measure. He builds visuals himself, so only suggest them.",
  prep: "WORK MODE: data preparation. Give clear Power Query (M) steps or Excel steps to clean and shape data, plus checks for data quality."
};
window.extraSystem = () => {
  let x = "";
  if (memory.length && S.memShare !== false) x += " Facts the owner asked you to remember: " + memory.slice(0, 40).map(m => "- " + m.text).join(" ") + ".";
  if (S.workMode && WORK_MODES[S.workMode]) x += " " + WORK_MODES[S.workMode];
  return x;
};

/* chat & voice shortcuts: "remember …", "remind me …", "add task …", "note …" */
window.hunterIntercept = async (text, voice) => {
  const t = text.trim();
  let m;
  if ((m = t.match(/^(please\s+)?remember( that)?\s+(.+)/i))){
    memory.unshift({ id: uid(), text: m[3], t: Date.now() }); saveMem();
    chat.push({ role: "user", content: t, t: Date.now() }, { role: "note", content: "🧠 Saved to memory: " + m[3], t: Date.now() }); saveChat(); renderChat();
    if (voice) await speak("Got it, I'll remember that.");
    return true;
  }
  if ((m = t.match(/^(note|save note|take a note)[:,]?\s+(.+)/i))){
    window.saveNote(m[2]); chat.push({ role: "user", content: t, t: Date.now() }, { role: "note", content: "📝 Note saved", t: Date.now() }); saveChat(); renderChat();
    if (voice) await speak("Note saved.");
    return true;
  }
  if (/^(remind me|set a reminder|reminder|add (a )?task|todo|to-do)\b/i.test(t)){
    chat.push({ role: "user", content: t, t: Date.now() }); saveChat(); renderChat();
    try{
      const task = await taskFromText(t);
      chat.push({ role: "note", content: "✅ Task added: " + task.text + (task.due ? " — " + new Date(task.due).toLocaleString() + ((S.ntfyTopic || window.HunterPhone) ? " (phone reminder set)" : " (set up reminders in Tools → Tasks)") : ""), t: Date.now() });
      if (voice) await speak("Done. " + task.text + (task.due ? ", " + new Date(task.due).toLocaleString([], { weekday: "long", hour: "numeric", minute: "2-digit" }) : ""));
    }catch(e){ chat.push({ role: "note", content: "⚠️ Couldn't add task: " + e.message, t: Date.now() }); }
    saveChat(); renderChat(); return true;
  }
  return false;
};

/* ======================================================================
   3) TASKS & REMINDERS (ntfy.sh push, free, no account)
   ====================================================================== */
let tasks = LS.get("hunter.tasks", []);   // {id,text,due,done,ntfy}
const saveTasks = () => LS.set("hunter.tasks", tasks);
if (!S.ntfyTopic) { S.ntfyTopic = ""; }
async function taskFromText(text){
  let task = { id: uid(), text: text.replace(/^(remind me( to)?|set a reminder( to)?|reminder:?|add (a )?task:?|todo:?|to-do:?)\s*/i, ""), due: null, done: false };
  try{
    const now = new Date();
    const out = await aiComplete(
      "Now is " + now.toString() + ". Convert this request into a task. Reply ONLY with JSON like {\"task\":\"short task text\",\"due\":\"YYYY-MM-DDTHH:MM\" or null}. Use local time. If a day is given without time use 09:00. Request: " + text,
      "You extract tasks and due times. Reply with JSON only.");
    const j = JSON.parse(out.match(/\{[\s\S]*\}/)[0]);
    if (j.task) task.text = j.task;
    if (j.due){ const d = new Date(j.due); if (!isNaN(d)) task.due = d.getTime(); }
  }catch{}
  tasks.unshift(task); saveTasks();
  if (task.due) await scheduleReminder(task);
  return task;
}
async function scheduleReminder(task){
  if (!S.ntfyTopic || !task.due || task.due < Date.now() + 30000) return;
  try{
    const r = await fetch("https://ntfy.sh/" + encodeURIComponent(S.ntfyTopic), { method: "POST", body: task.text,
      headers: { Title: "HUNTER reminder", Tags: "alarm_clock", At: String(Math.floor(task.due / 1000)), Click: location.hostname === "appassets.androidplatform.net" ? "https://hunter-web.pages.dev/" : location.origin + location.pathname } });
    const j = await r.json(); task.ntfy = j.id; saveTasks();
  }catch(e){ toast("Reminder not scheduled: " + e.message); }
}

/* ======================================================================
   4) DATA PREP (one-click clean of Excel/CSV, runs on the phone)
   ====================================================================== */
async function cleanWorkbook(file){
  await loadScript(XLSX_SRC);
  const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
  const name = wb.SheetNames[0];
  let rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: "" });
  const log = []; const before = rows.length;
  // trim + collapse spaces, numeric text -> numbers
  let numFixed = 0;
  rows = rows.map((r, ri) => r.map(v => {
    if (typeof v !== "string") return v;
    let s = v.replace(/\s+/g, " ").trim();
    if (ri > 0 && /^[-+]?[₹$€£]?\s?[\d,]+(\.\d+)?%?$/.test(s) && /\d/.test(s)){
      const pct = s.endsWith("%"); const n = parseFloat(s.replace(/[₹$€£,%\s]/g, ""));
      if (!isNaN(n)){ numFixed++; return pct ? n / 100 : n; }
    }
    return s;
  }));
  // drop blank rows
  rows = rows.filter(r => r.some(v => v !== "" && v != null));
  log.push(["Blank rows removed", before - rows.length]);
  // drop blank columns
  const width = Math.max(0, ...rows.map(r => r.length));
  const keep = []; for (let c = 0; c < width; c++) if (rows.some(r => r[c] !== "" && r[c] != null)) keep.push(c);
  log.push(["Blank columns removed", width - keep.length]);
  rows = rows.map(r => keep.map(c => r[c] ?? ""));
  // headers: trim, fill, make unique
  if (rows.length){
    const seen = {};
    rows[0] = rows[0].map((h, i) => {
      let x = String(h || "").trim() || "Column " + (i + 1);
      if (seen[x]) x = x + " (" + (++seen[x]) + ")"; else seen[x] = 1;
      return x;
    });
  }
  // duplicates
  const set = new Set(); const body = [];
  for (const r of rows.slice(1)){ const k = JSON.stringify(r); if (!set.has(k)){ set.add(k); body.push(r); } }
  log.push(["Duplicate rows removed", rows.length - 1 - body.length]);
  log.push(["Text numbers converted", numFixed]);
  rows = [rows[0] || []].concat(body);
  // column profile
  const profile = (rows[0] || []).map((h, c) => {
    const vals = body.map(r => r[c]).filter(v => v !== "" && v != null);
    const type = vals.every(v => typeof v === "number") ? "number" : vals.every(v => v instanceof Date) ? "date" : "text";
    return [h, type, vals.length, body.length - vals.length, new Set(vals.map(String)).size];
  });
  const out = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(out, XLSX.utils.aoa_to_sheet(rows, { cellDates: true }), "Cleaned");
  XLSX.utils.book_append_sheet(out, XLSX.utils.aoa_to_sheet([["Step", "Count"]].concat(log)), "Prep log");
  XLSX.utils.book_append_sheet(out, XLSX.utils.aoa_to_sheet([["Column", "Type", "Filled", "Blank", "Unique"]].concat(profile)), "Column profile");
  return { out, log, profile, rows: body.length, sheet: name, outName: file.name.replace(/\.(xlsx|xlsm|xls|csv)$/i, "") + "_clean.xlsx" };
}

/* ======================================================================
   5) IMAGE STUDIO: generate (Pollinations, free), edit (canvas), video frames
   ====================================================================== */
const ED = { src: null, rot: 0, flip: false, aspect: "orig", b: 100, c: 100, s: 100, sepia: 0, gray: 0, hue: 0, blur: 0, text: "", tpos: "bottom", tsize: 7 };
const PRESETS = {
  Original: { b: 100, c: 100, s: 100, sepia: 0, gray: 0, hue: 0 },
  Vivid: { b: 105, c: 115, s: 140, sepia: 0, gray: 0, hue: 0 },
  Cinematic: { b: 95, c: 125, s: 85, sepia: 15, gray: 0, hue: -10 },
  Warm: { b: 105, c: 105, s: 115, sepia: 25, gray: 0, hue: -8 },
  Cool: { b: 100, c: 108, s: 105, sepia: 0, gray: 0, hue: 15 },
  "B&W": { b: 105, c: 125, s: 0, sepia: 0, gray: 100, hue: 0 },
  Vintage: { b: 108, c: 90, s: 80, sepia: 45, gray: 0, hue: 0 },
  Moody: { b: 88, c: 130, s: 75, sepia: 10, gray: 0, hue: 0 }
};
function drawEditor(){
  const cv = document.getElementById("edCanvas"); if (!cv || !ED.src) return;
  const src = ED.src; const sw = src.videoWidth || src.width, sh = src.videoHeight || src.height;
  const k = Math.min(1, 1600 / Math.max(sw, sh));
  const rotW = (ED.rot % 180 ? sh : sw) * k, rotH = (ED.rot % 180 ? sw : sh) * k;
  const tmp = document.createElement("canvas"); tmp.width = rotW; tmp.height = rotH;
  const t = tmp.getContext("2d");
  t.translate(rotW / 2, rotH / 2); t.rotate(ED.rot * Math.PI / 180); if (ED.flip) t.scale(-1, 1);
  t.drawImage(src, -sw * k / 2, -sh * k / 2, sw * k, sh * k);
  // crop
  const ratios = { orig: rotW / rotH, "1:1": 1, "4:5": 4 / 5, "9:16": 9 / 16, "16:9": 16 / 9 };
  const r = ratios[ED.aspect]; let cw = rotW, ch = rotH;
  if (rotW / rotH > r) cw = rotH * r; else ch = rotW / r;
  cv.width = Math.round(cw); cv.height = Math.round(ch);
  const ctx = cv.getContext("2d");
  ctx.filter = `brightness(${ED.b}%) contrast(${ED.c}%) saturate(${ED.s}%) sepia(${ED.sepia}%) grayscale(${ED.gray}%) hue-rotate(${ED.hue}deg) blur(${ED.blur}px)`;
  ctx.drawImage(tmp, (rotW - cw) / 2, (rotH - ch) / 2, cw, ch, 0, 0, cw, ch);
  ctx.filter = "none";
  if (ED.text){
    const fs = Math.round(cv.width * ED.tsize / 100);
    ctx.font = "800 " + fs + "px system-ui, sans-serif"; ctx.textAlign = "center";
    ctx.lineWidth = Math.max(2, fs / 8); ctx.strokeStyle = "rgba(0,0,0,.85)"; ctx.fillStyle = "#fff";
    const lines = ED.text.split("\n"); const lh = fs * 1.15;
    let y = ED.tpos === "top" ? fs * 1.3 : ED.tpos === "middle" ? cv.height / 2 - (lines.length - 1) * lh / 2 : cv.height - fs * 0.7 - (lines.length - 1) * lh;
    for (const ln of lines){ ctx.strokeText(ln, cv.width / 2, y); ctx.fillText(ln, cv.width / 2, y); y += lh; }
  }
}
async function loadIntoEditor(source){
  // source: File/Blob, URL string, or canvas
  let el;
  if (source instanceof HTMLCanvasElement) el = source;
  else if (source instanceof Blob) el = await createImageBitmap(source);
  else el = await new Promise((res, rej) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = () => rej(new Error("image load failed")); i.src = source; });
  Object.assign(ED, { src: el, rot: 0, flip: false, aspect: "orig", text: "" }, PRESETS.Original, { blur: 0 });
  openPanel("editor");
}
function canvasBlob(cv, type = "image/jpeg", q = 0.92){ return new Promise(r => cv.toBlob(r, type, q)); }

/* ======================================================================
   TOOLS TAB UI
   ====================================================================== */
const TV = document.getElementById("toolsView");
let currentPanel = "home";
function openPanel(name){ currentPanel = name; renderTools(); TV.scrollTop = 0; }
const backBtn = '<button class="back" data-back>‹ Tools</button>';

function renderTools(){
  const P = currentPanel;
  if (P === "home"){
    const open = tasks.filter(t => !t.done).length;
    TV.innerHTML = `<div class="tgrid">
      <button class="tile" data-go="image"><i>🎨</i><b>Image Studio</b><span>Create images & logos, edit photos, video frames</span></button>
      <button class="tile" data-go="work"><i>💼</i><b>Work tools</b><span>Excel VBA, Power BI DAX, data prep</span></button>
      <button class="tile" data-go="tasks"><i>✅</i><b>Tasks</b><span>${open} open · phone reminders</span></button>
      <button class="tile" data-go="memory"><i>🧠</i><b>Memory & Notes</b><span>${memory.length} facts · ${notes.length} notes</span></button>
    </div>
    <div class="card" style="margin-top:10px"><h3>Quick tips</h3><div class="sub">
      In Chat or Voice say:<br>• <b>"remember</b> my car service is due in March"<br>• <b>"remind me</b> to call Ravi tomorrow 6pm"<br>• <b>"note</b> project idea: …"<br>• tap 📎 to ask about a photo, PDF or Excel file
    </div></div>
    <div class="card" style="margin-top:10px"><h3>Coming next</h3><div class="sub">🎬 Video editor: trim, auto-cut highlights, captions and trending-style shorts.</div></div>`;
  }

  if (P === "work"){
    TV.innerHTML = backBtn + `<div class="panel"><h2>💼 Work tools</h2>
      <div class="card"><h3>Chat mode</h3><div class="sub">Switch HUNTER's chat into an expert mode. Then just describe what you need in Chat.</div>
        <div class="chips">${[["", "Normal"], ["vba", "Excel VBA macros"], ["dax", "Power BI DAX"], ["prep", "Power Query / prep"]].map(([k, l]) => `<button class="chipb ${(S.workMode || "") === k ? "on" : ""}" data-mode="${k}">${l}</button>`).join("")}</div></div>
      <div class="card" style="margin-top:10px"><h3>One-click data prep</h3>
        <div class="sub">Pick an Excel or CSV file. HUNTER trims spaces, removes blank rows/columns and duplicates, fixes headers, converts text numbers (₹1,200 → 1200) and adds a column profile. Runs on your phone; the file isn't uploaded.</div>
        <div class="inline"><button class="btn primary" data-prep>Choose file & clean</button></div><div id="prepOut"></div></div>
      <div class="card" style="margin-top:10px"><h3>Quick starts</h3><div class="chips">
        ${["VBA: combine all sheets into one", "VBA: split sheet into files by column", "DAX: YTD, MTD and YoY % measures", "DAX: rank top 10 with ties", "Power Query: unpivot month columns"].map(q => `<button class="chipb" data-q="${esc(q)}">${esc(q)}</button>`).join("")}
      </div></div></div>`;
  }

  if (P === "tasks"){
    const fmt = d => new Date(d).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    TV.innerHTML = backBtn + `<div class="panel"><h2>✅ Tasks</h2>
      <div class="card"><textarea class="box" id="tNew" placeholder="e.g. Submit timesheet Friday 5pm"></textarea>
        <div class="inline"><button class="btn primary" data-addtask>Add (HUNTER reads the date)</button></div></div>
      <div class="card list" style="margin-top:10px">${tasks.length ? tasks.map(t => `<div class="it"><input type="checkbox" data-done="${t.id}" ${t.done ? "checked" : ""} style="width:auto;margin-top:3px"><div class="tx" style="${t.done ? "text-decoration:line-through;color:var(--muted)" : ""}">${esc(t.text)}${t.due ? `<div class="sm">⏰ ${fmt(t.due)}${t.ntfy ? " · reminder set" : ""}</div>` : ""}</div><button class="x" data-deltask="${t.id}">✕</button></div>`).join("") : '<div class="sub">No tasks yet.</div>'}</div>
      <div class="card" style="margin-top:10px"><h3>Phone reminders (free)</h3>
        <div class="sub">1. Install the free <b>ntfy</b> app from Play Store.<br>2. Tap <b>Create my topic</b>, then <b>Copy</b>.<br>3. In ntfy tap <b>+</b>, paste the topic, Subscribe.<br>Reminders then pop up even when HUNTER is closed. Keep the topic private, like a password.</div>
        <label>Your topic</label><input id="ntfyTopic" value="${esc(S.ntfyTopic || "")}" placeholder="tap Create my topic">
        <div class="inline"><button class="btn" data-mktopic>Create my topic</button><button class="btn" data-copytopic>Copy</button><button class="btn" data-testpush>Send test</button></div></div></div>`;
  }

  if (P === "memory"){
    TV.innerHTML = backBtn + `<div class="panel"><h2>🧠 Memory & Notes</h2>
      <div class="card"><h3>Memory (HUNTER uses these in every chat)</h3>
        <label class="toggle" style="margin:0 0 8px"><span class="sub">Share memory facts with the AI in chats (cloud AIs like Groq/Gemini see them)</span><input type="checkbox" id="memShare" ${S.memShare !== false ? "checked" : ""}></label>
        <div class="inline" style="margin-top:0"><input id="mNew" placeholder="e.g. My manager is Priya" style="flex:1"><button class="btn primary" data-addmem>Add</button></div>
        <div class="list" style="margin-top:6px">${memory.map(m => `<div class="it"><div class="tx">${esc(m.text)}</div><button class="x" data-delmem="${m.id}">✕</button></div>`).join("") || '<div class="sub">Nothing yet. Say "remember …" in chat.</div>'}</div></div>
      <div class="card" style="margin-top:10px"><h3>Notes</h3>
        <input id="nSearch" placeholder="Search notes…">
        <textarea class="box" id="nNew" placeholder="Write a note…" style="margin-top:8px;min-height:60px"></textarea>
        <div class="inline"><button class="btn primary" data-addnote>Save note</button></div>
        <div class="list" id="nList" style="margin-top:6px"></div></div>
      <div class="sub" style="margin:10px 2px">Stored only on this phone. Tip: in chat, tap <b>save note</b> under any reply.</div></div>`;
    const paint = () => {
      const q = (document.getElementById("nSearch").value || "").toLowerCase();
      const list = notes.filter(n => !q || n.text.toLowerCase().includes(q));
      const nl = document.getElementById("nList");
      nl.innerHTML = list.map(n => `<div class="it"><div class="tx">${md(n.text)}<div class="sm">${new Date(n.t).toLocaleString()}</div></div><button class="x" data-delnote="${n.id}">✕</button></div>`).join("") || '<div class="sub">No notes.</div>';
      nl.querySelectorAll("[data-delnote]").forEach(b => b.onclick = () => { notes = notes.filter(n => n.id !== b.dataset.delnote); saveNotes(); renderTools(); });
    };
    document.getElementById("nSearch").oninput = paint; paint();
  }

  if (P === "image"){
    TV.innerHTML = backBtn + `<div class="panel"><h2>🎨 Image Studio</h2>
      <div class="card"><h3>Create an image or logo</h3>
        <textarea class="box" id="gPrompt" placeholder="e.g. Minimal logo for HUNTER, a stylised falcon, cyan and purple">${esc(LS.get("hunter.lastPrompt", ""))}</textarea>
        <div class="chips" id="gStyle">${["Photo", "Logo", "Illustration", "Poster", "3D", "Anime"].map((x, i) => `<button class="chipb ${i === 0 ? "on" : ""}" data-style="${x}">${x}</button>`).join("")}</div>
        <div class="chips" id="gSize">${[["1:1", 1024, 1024], ["9:16", 768, 1344], ["16:9", 1344, 768], ["4:5", 896, 1120]].map(([l, w, h], i) => `<button class="chipb ${i === 0 ? "on" : ""}" data-w="${w}" data-h="${h}">${l}</button>`).join("")}</div>
        <div class="inline"><button class="btn" data-improve>✨ Improve prompt</button><button class="btn primary" data-gen>Generate</button></div>
        <div id="gOut"></div>
        <div class="hint">Made free on your Cloudflare account (no watermark, ~150 images/day). If that's used up, HUNTER falls back to Pollinations, which may add a watermark.</div>
        <details style="margin-top:8px"><summary class="sub">Backup: Pollinations key (optional)</summary>
          <div class="sub" style="margin-top:6px">Sign up free at <b>enter.pollinations.ai</b> → create a key → paste it here. Stored only on this phone.</div>
          <input id="polKey" type="password" value="${esc(S.polKey || "")}" placeholder="sk_… or pk_…" style="margin-top:6px"></details></div>
      <div class="card" style="margin-top:10px"><h3>Edit a photo</h3>
        <div class="inline"><button class="btn primary" data-ed="camera">📷 Camera</button><button class="btn" data-ed="gallery">🖼 Gallery</button></div></div>
      <div class="card" style="margin-top:10px"><h3>Shots from a YouTube link</h3>
        <div class="sub">Paste a YouTube or Shorts link: HUNTER loads YouTube's official cover and 3 auto-captured moments (about 25%, 50% and 75% in).</div>
        <div class="inline"><input id="ytUrl" placeholder="https://youtu.be/…" style="flex:1"><button class="btn primary" data-yt>Get shots</button></div>
        <div class="frames" id="ytFrames"></div></div>
      <div class="card" style="margin-top:10px"><h3>Grab shots from a video</h3>
        <div class="sub">Pick a video saved on your phone. Scrub to a moment and capture it, or let HUNTER pick 6 shots. For YouTube or Kick moments you choose yourself: use your phone's <b>Screen recorder</b> while the video plays, then pick that recording here and tap <b>Auto-pick 6 shots</b>.</div>
        <div class="inline"><button class="btn primary" data-vid>🎬 Choose video</button></div>
        <video id="vEl" controls playsinline style="width:100%;border-radius:10px;margin-top:8px;display:none"></video>
        <div class="inline" id="vBtns" style="display:none"><button class="btn" data-cap>Capture this frame</button><button class="btn" data-auto>Auto-pick 6 shots</button></div>
        <div class="frames" id="vFrames"></div></div></div>`;
  }

  if (P === "editor"){
    TV.innerHTML = `<button class="back" data-go="image">‹ Image Studio</button><div class="panel"><h2>Edit</h2>
      <canvas id="edCanvas"></canvas>
      <div class="chips">${Object.keys(PRESETS).map(k => `<button class="chipb" data-preset="${k}">${k}</button>`).join("")}</div>
      <div class="chips">${["orig", "1:1", "4:5", "9:16", "16:9"].map(a => `<button class="chipb ${ED.aspect === a ? "on" : ""}" data-aspect="${a}">${a === "orig" ? "Original" : a}</button>`).join("")}
        <button class="chipb" data-rot>⟳ Rotate</button><button class="chipb" data-flip>⇋ Flip</button></div>
      <div class="card" style="margin-top:10px">
        ${[["b", "Brightness", 50, 150], ["c", "Contrast", 50, 160], ["s", "Saturation", 0, 200], ["sepia", "Warmth", 0, 100], ["hue", "Tint", -60, 60], ["blur", "Soften", 0, 6]].map(([k, l, mn, mx]) => `<div class="slider"><span style="width:72px">${l}</span><input type="range" min="${mn}" max="${mx}" step="${k === "blur" ? 0.5 : 1}" value="${ED[k]}" data-sl="${k}"></div>`).join("")}
      </div>
      <div class="card" style="margin-top:10px"><h3>Text / caption</h3>
        <textarea class="box" id="edText" style="min-height:50px" placeholder="Add text on the image">${esc(ED.text)}</textarea>
        <div class="chips">${["top", "middle", "bottom"].map(p => `<button class="chipb ${ED.tpos === p ? "on" : ""}" data-tpos="${p}">${p}</button>`).join("")}
          <div class="slider" style="flex:1"><span>Size</span><input type="range" min="3" max="15" value="${ED.tsize}" data-tsize></div></div>
        <div class="inline"><button class="btn" data-aicap>✨ Trending caption & hashtags</button></div><div id="aiCapOut" class="sub" style="margin-top:6px"></div></div>
      <div class="inline" style="margin:12px 0 20px"><button class="btn primary" data-save>Save / Share</button><button class="btn" data-ask>Ask HUNTER about it</button></div></div>`;
    drawEditor();
  }
  bindTools();
}

function bindTools(){
  TV.querySelectorAll("[data-back]").forEach(b => b.onclick = () => openPanel("home"));
  TV.querySelectorAll("[data-go]").forEach(b => b.onclick = () => openPanel(b.dataset.go));
  const on = (sel, fn) => TV.querySelectorAll(sel).forEach(b => b.onclick = () => fn(b));
  const gotoChat = () => document.querySelector('nav button[data-v="chatView"]').click();

  /* work */
  on("[data-mode]", b => { S.workMode = b.dataset.mode; saveS(); renderTools(); toast(b.dataset.mode ? "Chat mode: " + b.textContent : "Normal chat"); });
  on("[data-q]", b => { const q = b.dataset.q; if (q.startsWith("VBA")) S.workMode = "vba"; else if (q.startsWith("DAX")) S.workMode = "dax"; else S.workMode = "prep"; saveS(); gotoChat(); ask(q.replace(/^\w+(\s\w+)?:\s*/, "")); });
  on("[data-prep]", async () => {
    const f = await pickFile(".xlsx,.xls,.xlsm,.csv"); if (!f) return;
    const out = document.getElementById("prepOut"); out.innerHTML = '<div class="sub" style="margin-top:8px">Cleaning…</div>';
    try{
      const r = await cleanWorkbook(f);
      out.innerHTML = `<table class="mini" style="margin-top:8px">${r.log.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join("")}<tr><td>Rows kept</td><td>${r.rows}</td></tr></table>
        <table class="mini" style="margin-top:8px"><tr><th>Column</th><th>Type</th><th>Blank</th></tr>${r.profile.slice(0, 30).map(p => `<tr><td>${esc(String(p[0]))}</td><td>${p[1]}</td><td>${p[3]}</td></tr>`).join("")}</table>
        <div class="inline"><button class="btn primary" id="prepDl">Download cleaned file</button><button class="btn" id="prepAsk">Ask HUNTER for insights</button></div>`;
      document.getElementById("prepDl").onclick = () => XLSX.writeFile(r.out, r.outName);
      document.getElementById("prepAsk").onclick = () => {
        const sample = XLSX.utils.sheet_to_csv(r.out.Sheets.Cleaned).split("\n").slice(0, 60).join("\n");
        gotoChat();
        ask("📊 " + f.name + " — suggest insights, DAX measures and visuals", { aiText: "Cleaned dataset \"" + f.name + "\" (" + r.rows + " rows). Column profile: " + JSON.stringify(r.profile) + "\nFirst rows (CSV):\n" + sample + "\n\nSuggest: 3-5 key insights to check, useful DAX measures (code), and which Power BI visuals fit. He builds the visuals himself." });
      };
    }catch(e){ out.innerHTML = '<div class="res" style="color:var(--bad)">✗ ' + esc(e.message) + "</div>"; }
  });

  /* tasks */
  on("[data-addtask]", async b => { const v = document.getElementById("tNew").value.trim(); if (!v) return; b.disabled = true; b.textContent = "Adding…"; await taskFromText(v); renderTools(); toast("Task added"); });
  TV.querySelectorAll("[data-done]").forEach(c => c.onchange = () => { const t = tasks.find(x => x.id === c.dataset.done); t.done = c.checked; saveTasks(); renderTools(); });
  on("[data-deltask]", b => { const t = tasks.find(x => x.id === b.dataset.deltask); tasks = tasks.filter(x => x !== t); saveTasks(); renderTools();
    if (t && t.ntfy && S.ntfyTopic) fetch("https://ntfy.sh/" + encodeURIComponent(S.ntfyTopic) + "/" + t.ntfy, { method: "DELETE" }).catch(() => {}); });
  const topicEl = document.getElementById("ntfyTopic");
  if (topicEl) topicEl.onchange = () => { S.ntfyTopic = topicEl.value.trim(); saveS(); };
  on("[data-mktopic]", () => { if (S.ntfyTopic && !confirm("Replace your current topic? You'd need to subscribe again in ntfy.")) return; S.ntfyTopic = "hunter-" + crypto.getRandomValues(new Uint32Array(2)).join("").slice(0, 14); saveS(); renderTools(); toast("Topic created — now copy it into ntfy"); });
  on("[data-copytopic]", () => { if (!S.ntfyTopic) return toast("Create a topic first"); navigator.clipboard.writeText(S.ntfyTopic); toast("Copied"); });
  on("[data-testpush]", async () => {
    if (!S.ntfyTopic) return toast("Create a topic first");
    try{ await fetch("https://ntfy.sh/" + encodeURIComponent(S.ntfyTopic), { method: "POST", body: "Reminders are working ✅", headers: { Title: "HUNTER", Tags: "robot" } }); toast("Sent — check your notifications"); }
    catch(e){ toast("Failed: " + e.message); }
  });

  /* memory & notes */
  const ms = document.getElementById("memShare"); if (ms) ms.onchange = () => { S.memShare = ms.checked; saveS(); toast(ms.checked ? "Memory shared with AI chats" : "Memory kept private"); };
  on("[data-addmem]", () => { const v = document.getElementById("mNew").value.trim(); if (!v) return; memory.unshift({ id: uid(), text: v, t: Date.now() }); saveMem(); renderTools(); });
  on("[data-delmem]", b => { memory = memory.filter(m => m.id !== b.dataset.delmem); saveMem(); renderTools(); });
  on("[data-addnote]", () => { const v = document.getElementById("nNew").value.trim(); if (!v) return; notes.unshift({ id: uid(), text: v, t: Date.now() }); saveNotes(); renderTools(); });

  /* image: generate */
  on("#gStyle [data-style]", b => { TV.querySelectorAll("#gStyle .chipb").forEach(x => x.classList.toggle("on", x === b)); });
  on("#gSize [data-w]", b => { TV.querySelectorAll("#gSize .chipb").forEach(x => x.classList.toggle("on", x === b)); });
  on("[data-improve]", async b => {
    const el = document.getElementById("gPrompt"); if (!el.value.trim()) return toast("Describe your image first");
    b.disabled = true; b.textContent = "Improving…";
    try{ el.value = (await aiComplete("Rewrite this into one vivid, specific image-generation prompt (max 60 words). Style: " + TV.querySelector("#gStyle .on").dataset.style + ". Only output the prompt.\n\n" + el.value)).replace(/^["']|["']$/g, ""); }
    catch(e){ toast(e.message); }
    b.disabled = false; b.textContent = "✨ Improve prompt";
  });
  on("[data-gen]", async b => {
    const p = document.getElementById("gPrompt").value.trim(); if (!p) return toast("Describe your image first");
    LS.set("hunter.lastPrompt", p);
    const style = TV.querySelector("#gStyle .on").dataset.style; const sz = TV.querySelector("#gSize .on");
    const add = { Photo: ", photorealistic, natural light, high detail", Logo: ", minimal flat vector logo, clean shapes, centered, plain white background, no text artifacts", Illustration: ", digital illustration, rich colors", Poster: ", bold poster design, striking composition", "3D": ", 3D render, soft studio lighting", Anime: ", anime style, detailed" }[style];
    const seed = Math.floor(Math.random() * 1e9);
    const qs = "?width=" + sz.dataset.w + "&height=" + sz.dataset.h + "&seed=" + seed + "&nologo=true&model=flux";
    let url = "https://image.pollinations.ai/prompt/" + encodeURIComponent(p + add) + qs;
    const out = document.getElementById("gOut");
    out.innerHTML = '<div class="sub" style="margin-top:10px">Creating… (10–40 s)</div>'; b.disabled = true;
    const relay = S.imgRelay === undefined ? "https://hunter-images.rvsagar-rao.workers.dev" : S.imgRelay;
    let done = false;
    if (relay){
      try{
        const r = await fetch(relay, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: p + add }) });
        if (!r.ok) throw new Error(r.status + " " + (await r.text()).slice(0, 120));
        // FLUX returns a square image: centre-crop to the chosen shape
        const bm = await createImageBitmap(await r.blob());
        const want = sz.dataset.w / sz.dataset.h; let cw = bm.width, ch = bm.height;
        if (want > 1) ch = Math.round(cw / want); else if (want < 1) cw = Math.round(ch * want);
        const c = document.createElement("canvas"); c.width = cw; c.height = ch;
        c.getContext("2d").drawImage(bm, (bm.width - cw) / 2, (bm.height - ch) / 2, cw, ch, 0, 0, cw, ch);
        url = URL.createObjectURL(await canvasBlob(c, "image/jpeg", 0.93)); done = true;
      }catch(e){ toast("Cloudflare image failed (" + e.message + "), using backup"); }
    }
    if (!done && S.polKey){
      try{
        const r = await fetch("https://gen.pollinations.ai/image/" + encodeURIComponent(p + add) + qs, { headers: { Authorization: "Bearer " + S.polKey } });
        if (!r.ok) throw new Error(r.status + " " + (await r.text()).slice(0, 120));
        url = URL.createObjectURL(await r.blob());
      }catch(e){ toast("Account key failed (" + e.message + "), using free mode"); }
    }
    const img = new Image(); img.crossOrigin = "anonymous"; img.className = "genimg";
    img.onload = () => {
      b.disabled = false; out.innerHTML = ""; out.appendChild(img);
      out.insertAdjacentHTML("beforeend", '<div class="inline"><button class="btn primary" id="gEdit">Edit / add text</button><button class="btn" id="gSave">Save / Share</button><button class="btn" id="gAgain">Another version</button></div>');
      document.getElementById("gEdit").onclick = () => loadIntoEditor(img.src);
      document.getElementById("gSave").onclick = async () => {
        try{ const blob = await (await fetch(img.src)).blob(); shareOrDownload(blob, "hunter-" + style.toLowerCase() + "-" + seed + ".jpg"); }
        catch{ window.open(img.src, "_blank"); toast("Long-press the image to save it"); }
      };
      document.getElementById("gAgain").onclick = () => TV.querySelector("[data-gen]").click();
    };
    img.onerror = () => {
      if (img.crossOrigin){ img.removeAttribute("crossorigin"); img.crossOrigin = null; img.src = url + "&r=1"; return; } // retry for display only
      b.disabled = false; out.innerHTML = '<div class="res" style="color:var(--bad)">✗ The free image service is busy. Wait 15 seconds and try again.</div>'; };
    img.src = url;
  });

  /* image: edit sources */
  const pk = document.getElementById("polKey"); if (pk) pk.onchange = () => { S.polKey = pk.value.replace(/\s+/g, ""); saveS(); renderTools(); toast(S.polKey ? "Key saved: no watermark" : "Key removed"); };
  on("[data-yt]", async b => {
    const v = document.getElementById("ytUrl").value.trim();
    const m = v.match(/(?:youtu\.be\/|v=|\/shorts\/|\/live\/|\/embed\/)([\w-]{11})/) || v.match(/^([\w-]{11})$/);
    const box = document.getElementById("ytFrames");
    if (!m){ box.innerHTML = '<div class="res" style="color:var(--bad)">Paste a YouTube video or Shorts link.</div>'; return; }
    const id = m[1]; box.innerHTML = "";
    const shots = [["maxresdefault", "Cover"], ["hq1", "~25%"], ["hq2", "~50%"], ["hq3", "~75%"]];
    for (const [f, label] of shots){
      const im = new Image(); im.crossOrigin = "anonymous"; im.title = label;
      im.onload = () => { if (f === "maxresdefault" && im.naturalWidth <= 120){ im.src = "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg"; return; } im.onclick = () => loadIntoEditor(im.src); };
      im.onerror = () => { if (im.src.includes("maxresdefault")){ im.src = "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg"; return; } if (im.crossOrigin){ im.crossOrigin = null; im.removeAttribute("crossorigin"); im.src = im.src + "?r"; im.onclick = () => { window.open(im.src, "_blank"); toast("Long-press to save"); }; } else im.remove(); };
      im.src = "https://i.ytimg.com/vi/" + id + "/" + f + ".jpg"; box.appendChild(im);
    }
    toast("Tap a shot to edit it");
  });
  on("[data-ed]", async b => { const f = await pickFile("image/*", b.dataset.ed === "camera" ? "environment" : null); if (f) loadIntoEditor(f); });

  /* video frames */
  const vEl = document.getElementById("vEl");
  on("[data-vid]", async () => {
    const f = await pickFile("video/*"); if (!f) return;
    vEl.src = URL.createObjectURL(f); vEl.style.display = "block"; document.getElementById("vBtns").style.display = "flex"; document.getElementById("vFrames").innerHTML = "";
  });
  const grab = () => { const c = document.createElement("canvas"); c.width = vEl.videoWidth; c.height = vEl.videoHeight; c.getContext("2d").drawImage(vEl, 0, 0); return c; };
  const addFrame = (c) => {
    const im = new Image(); im.src = c.toDataURL("image/jpeg", 0.8); im.onclick = () => loadIntoEditor(c);
    document.getElementById("vFrames").appendChild(im);
  };
  on("[data-cap]", () => { if (!vEl.videoWidth) return toast("Load a video first"); addFrame(grab()); toast("Captured — tap it to edit"); });
  on("[data-auto]", async b => {
    if (!vEl.duration) return toast("Load a video first");
    b.disabled = true; vEl.pause(); const d = vEl.duration;
    // sample 18 points, keep the 6 sharpest/most colourful
    const cands = [];
    for (let i = 1; i <= 18; i++){
      vEl.currentTime = d * i / 19; await new Promise(r => vEl.onseeked = r);
      const c = grab(); const s = document.createElement("canvas"); s.width = 64; s.height = 36;
      const x = s.getContext("2d"); x.drawImage(c, 0, 0, 64, 36); const px = x.getImageData(0, 0, 64, 36).data;
      let edge = 0, sat = 0, lum = 0;
      for (let p = 4; p < px.length; p += 4){ const l = (px[p] + px[p + 1] + px[p + 2]) / 3; edge += Math.abs(l - (px[p - 4] + px[p - 3] + px[p - 2]) / 3); sat += Math.max(px[p], px[p + 1], px[p + 2]) - Math.min(px[p], px[p + 1], px[p + 2]); lum += l; }
      lum /= px.length / 4; const score = edge + sat * 0.5 - Math.abs(lum - 128) * 20;
      cands.push({ c, score });
    }
    cands.sort((a, b2) => b2.score - a.score).slice(0, 6).forEach(x => addFrame(x.c));
    b.disabled = false; toast("Picked 6 shots — tap one to edit");
  });

  /* editor */
  on("[data-preset]", b => { Object.assign(ED, PRESETS[b.dataset.preset]); renderTools(); });
  on("[data-aspect]", b => { ED.aspect = b.dataset.aspect; renderTools(); });
  on("[data-rot]", () => { ED.rot = (ED.rot + 90) % 360; drawEditor(); });
  on("[data-flip]", () => { ED.flip = !ED.flip; drawEditor(); });
  TV.querySelectorAll("[data-sl]").forEach(r => r.oninput = () => { ED[r.dataset.sl] = +r.value; drawEditor(); });
  const tx = document.getElementById("edText"); if (tx) tx.oninput = () => { ED.text = tx.value; drawEditor(); };
  on("[data-tpos]", b => { ED.tpos = b.dataset.tpos; ED.text = document.getElementById("edText").value; renderTools(); });
  const ts = TV.querySelector("[data-tsize]"); if (ts) ts.oninput = () => { ED.tsize = +ts.value; drawEditor(); };
  on("[data-save]", async () => { const cv = document.getElementById("edCanvas"); shareOrDownload(await canvasBlob(cv), "hunter-edit-" + Date.now() + ".jpg"); });
  on("[data-ask]", async () => {
    const cv = document.getElementById("edCanvas"); const img = await imageToJpegB64(cv);
    gotoChat(); setAttachment({ name: "edited image", thumb: img.url, label: "📷 image", images: [img] }); document.getElementById("input").focus();
  });
  on("[data-aicap]", async b => {
    if (!PROV.gemini.ready()) return toast("Needs the Gemini key (Settings)");
    b.disabled = true; const out = document.getElementById("aiCapOut"); out.textContent = "Thinking…";
    try{
      const img = await imageToJpegB64(document.getElementById("edCanvas"), 768);
      let txt = "";
      await withTimeout(sig => streamGemini([{ role: "system", content: "You are a social media expert for Indian audiences." },
        { role: "user", content: "Look at this image. Give: 1) a short punchy on-image caption (max 6 words), 2) an Instagram caption (1-2 lines), 3) 10 trending, relevant hashtags, 4) which filter preset fits best from: " + Object.keys(PRESETS).join(", ") + ". Keep it compact.", images: [img] }], t => txt += t, sig), 45000);
      out.innerHTML = md(txt);
      const first = (txt.match(/1\)\s*[*"“]*([^\n*"”]+)/) || [])[1];
      if (first){ const use = document.createElement("button"); use.className = "btn"; use.style.marginTop = "6px"; use.textContent = "Use caption on image"; use.onclick = () => { ED.text = first.trim(); renderTools(); }; out.appendChild(use); }
    }catch(e){ out.textContent = "✗ " + e.message; }
    b.disabled = false;
  });
}

renderTools();
document.querySelector('nav button[data-v="toolsView"]').addEventListener("click", () => { if (currentPanel === "home") renderTools(); });
