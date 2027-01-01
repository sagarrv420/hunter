/* HUNTER Expenses: the personal expense ledger from the "Personal Expense Tracker SRS v1.1".
   - Offline first: everything lives in this phone's own database (IndexedDB) and works without internet.
   - Money is stored in paise (whole numbers), never floating point.
   - Records have stable ids, versions, timestamps and deletion markers so Google Drive sync can merge safely.
   - Gmail / bank SMS spends (Tools > Spends) only appear as suggestions; nothing is added without your tap. */
"use strict";
(function(){

/* ======================= basics ======================= */
const DAY = 86400000;
const CATS0 = [
  { category_id: "food", category_name: "Food", icon: "🍽️" },
  { category_id: "travel", category_name: "Travel", icon: "🚕" },
  { category_id: "fuel", category_name: "Fuel", icon: "⛽" },
  { category_id: "shopping", category_name: "Shopping", icon: "🛍️" },
  { category_id: "groceries", category_name: "Groceries", icon: "🥬" },
  { category_id: "electronics", category_name: "Electronics", icon: "🔌" },
  { category_id: "bills", category_name: "Bills & recharges", icon: "🧾" },
  { category_id: "rent", category_name: "Rent & housing", icon: "🏠" },
  { category_id: "subs", category_name: "Subscriptions", icon: "📺" },
  { category_id: "fun", category_name: "Entertainment", icon: "🎬" },
  { category_id: "health", category_name: "Health", icon: "💊" },
  { category_id: "education", category_name: "Education", icon: "🎓" },
  { category_id: "loans", category_name: "Loans & cards", icon: "💳" },
  { category_id: "other", category_name: "Other / Miscellaneous", icon: "📦" }
];
const SAME = { rent: /^(house )?rent\b|^housing/, subs: /^subscription/, fun: /^entertainment/, health: /^(health|medical)/, education: /^education/, loans: /^(loan|emi)/ };   // names you may already have added yourself
const PAY = { card: "Card", cash: "Cash", other: "Other" };   // how it was paid; older spends have none
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const rupees = p => (p / 100);
const inr = p => { const v = Math.round(p) / 100; return "₹" + v.toLocaleString("en-IN", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
const inrShort = p => { const v = p / 100; return v >= 100000 ? "₹" + (v / 100000).toFixed(v >= 1e6 ? 0 : 1) + "L" : v >= 1000 ? "₹" + (v / 1000).toFixed(v >= 10000 ? 0 : 1) + "k" : "₹" + Math.round(v); };
const toPaise = s => { const m = String(s).replace(/[,\s₹]/g, "").match(/^(\d{1,9})(?:\.(\d{1,2}))?$/); return m ? +m[1] * 100 + +(m[2] || "0").padEnd(2, "0") : NaN; };
const pad = n => String(n).padStart(2, "0");
const ymd = t => { const d = new Date(t); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const ym = t => { const d = new Date(t); return d.getFullYear() + "-" + pad(d.getMonth() + 1); };
const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const startOfMonth = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); };
const addMonths = (t, n) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth() + n, 1).getTime(); };
const daysIn = (y, m0) => new Date(y, m0 + 1, 0).getDate();
const weekStartDay = () => (SETTINGS.week_start_day ?? 1);              // 1 = Monday (configurable)
const startOfWeek = t => { const s = startOfDay(t), d = new Date(s).getDay(); return s - ((d - weekStartDay() + 7) % 7) * DAY; };
const fmtDate = t => new Date(t).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
const fmtDay = t => new Date(t).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
const fmtTime = t => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const monthName = t => new Date(t).toLocaleDateString([], { month: "long", year: "numeric" });
const localInput = t => { const d = new Date(t); return ymd(t) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()); };
const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const e$ = s => esc(String(s == null ? "" : s));

/* ======================= database (IndexedDB) ======================= */
const STORES = ["expenses", "receipts", "rules", "budgets", "meta"];
let db = null;
function openDb(){
  return new Promise((res, rej) => {
    const r = indexedDB.open("hunter-expenses", 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      const ex = d.createObjectStore("expenses", { keyPath: "expense_id" });
      ex.createIndex("by_date", "transaction_datetime"); ex.createIndex("by_category", "category_id");
      d.createObjectStore("receipts", { keyPath: "receipt_id" }).createIndex("by_expense", "expense_id");
      d.createObjectStore("rules", { keyPath: "recurring_id" });
      d.createObjectStore("budgets", { keyPath: "budget_id" });
      d.createObjectStore("meta", { keyPath: "k" });
    };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
function tx(store, mode, fn){
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode), s = t.objectStore(store); let out;
    Promise.resolve(fn(s)).then(v => { out = v; });
    t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
const getAll = store => tx(store, "readonly", s => new Promise(r => { const q = s.getAll(); q.onsuccess = () => r(q.result); }));
const put = (store, v) => tx(store, "readwrite", s => { s.put(v); });
const del = (store, k) => tx(store, "readwrite", s => { s.delete(k); });
const getOne = (store, k) => tx(store, "readonly", s => new Promise(r => { const q = s.get(k); q.onsuccess = () => r(q.result); }));

/* in-memory copies (personal scale: thousands of rows) */
let EXP = [], RULES = [], BUDGETS = [], CATS = [], SETTINGS = {}, META = {};
let ready = false, readyWaiters = [];
const whenReady = () => ready ? Promise.resolve() : new Promise(r => readyWaiters.push(r));
async function setMeta(k, v){ META[k] = v; await put("meta", { k, v }); }

async function boot(){
  try { db = await openDb(); }
  catch (e) { console.warn("expenses db", e); return; }
  const meta = await getAll("meta"); meta.forEach(m => META[m.k] = m.v);
  EXP = await getAll("expenses"); RULES = await getAll("rules"); BUDGETS = await getAll("budgets");
  if (!META.categories){
    await saveCats(CATS0.map((c, i) => Object.assign({ is_active: true, sort_order: i }, c)), true);
  } else {
    // existing phones: add the newer categories just before Other, unless you already made one like it
    const have = META.categories, other = have.find(c => c.category_id === "other"), at = other ? other.sort_order : have.length;
    const add = CATS0.filter(c => !have.some(x => x.category_id === c.category_id || (x.custom && SAME[c.category_id] && SAME[c.category_id].test(norm(x.category_name)))));
    if (add.length) await saveCats(have.concat(add.map((c, i) => Object.assign({ is_active: true, sort_order: at - 0.5 + i * 0.01 }, c))));
  }
  CATS = META.categories;
  SETTINGS = Object.assign({ week_start_day: 1, reminder_enabled: false, reminder_time: "21:00", backup_preference: "drive" }, META.settings || {});
  ready = true; readyWaiters.splice(0).forEach(r => r());
  await runRecurring();
  pushWidget();
  if (currentPanel === "home" && document.querySelector("#toolsView .tgrid")) renderTools();
  if (typeof renderHome === "function" && document.getElementById("homeView").classList.contains("active")) renderHome();
}

/* ======================= categories (SRS 3: centrally managed; ids never change, so old expenses keep their meaning) ======================= */
async function saveCats(list, asDefault){
  const prev = await getOne("meta", "categories");
  const rec = asDefault ? { k: "categories", v: list, updated_at: 0, version: 0, sync_status: "synced" }   // starting list: any synced list wins over it
    : { k: "categories", v: list, updated_at: Date.now(), version: ((prev && prev.version) || 0) + 1, sync_status: "pending" };
  await put("meta", rec); META.categories = list; CATS = list; changed();
}
async function addCategory(name){
  const clean = String(name || "").replace(/\s+/g, " ").trim().slice(0, 30);
  if (!clean) return null;
  const hit = CATS.find(c => norm(c.category_name) === norm(clean));
  if (hit){ if (!hit.is_active) await saveCats(CATS.map(c => c === hit ? Object.assign({}, c, { is_active: true }) : c)); return hit.category_id; }
  const other = CATS.find(c => c.category_id === "other");
  const c = { category_id: "c_" + uid().replace(/-/g, "").slice(0, 10), category_name: clean.replace(/^\w/, x => x.toUpperCase()), icon: "🏷️",
    is_active: true, custom: true, sort_order: (other ? other.sort_order : CATS.length) - 0.01 * (CATS.filter(x => x.custom).length + 1) };
  await saveCats(CATS.concat([c]));
  return c.category_id;
}

/* ======================= records ======================= */
const live = () => EXP.filter(e => !e.is_deleted);
const catOf = id => CATS.find(c => c.category_id === id) || { category_id: id, category_name: id || "Other", icon: "📦" };
const activeCats = () => CATS.filter(c => c.is_active).sort((a, b) => a.sort_order - b.sort_order);

async function saveExpense(fields, existing){
  const now = Date.now();
  const amount = Math.round(fields.amount);
  if (!(amount > 0)) throw new Error("Enter an amount greater than zero.");
  if (!fields.category_id) throw new Error("Choose a category.");
  const e = existing ? Object.assign({}, existing) : {
    expense_id: uid(), created_at: now, version: 0, is_deleted: false, recurring_rule_id: null, source: "manual", receipt_ids: []
  };
  Object.assign(e, {
    amount, category_id: fields.category_id,
    description: String(fields.description || "").trim().slice(0, 140),
    notes: String(fields.notes || "").trim().slice(0, 2000),
    tags: (fields.tags || []).map(t => String(t).trim().toLowerCase()).filter(Boolean).slice(0, 12),
    transaction_datetime: fields.transaction_datetime || now,
    updated_at: now, version: (e.version || 0) + 1, sync_status: "pending"
  });
  for (const k of ["source", "source_ref", "recurring_rule_id", "occurrence_key", "receipt_ids", "pay_by"]) if (k in fields) e[k] = fields[k];
  await put("expenses", e);
  const i = EXP.findIndex(x => x.expense_id === e.expense_id); if (i >= 0) EXP[i] = e; else EXP.push(e);
  if (e.source !== "recurring" && norm(e.description)) learn(e.description, e.category_id);
  changed(); checkBudgets(e); toN8n(e);
  return e;
}
/* optional copy to your own HUNTER Cloud (Settings → "Copy my spends to HUNTER Cloud"); fire-and-forget */
function toN8n(e){
  try {
    const c = typeof S !== "undefined" && S.n8n; if (!c || !c.syncSpends || !c.url || !c.key) return;
    const cat = catOf(e.category_id);
    fetch(c.url.replace(/\/+$/,"") + "/hunter-spends", { method: "POST",
      headers: { "Content-Type": "application/json", "X-Hunter-Key": c.key, "ngrok-skip-browser-warning": "1" },
      body: JSON.stringify({ expense_id: e.expense_id, amount: e.amount, category: cat.category_name, description: e.description || "",
        source: e.source || "", spent_at: new Date(e.transaction_datetime).toISOString(), deleted: !!e.is_deleted }) }).catch(() => {});
  } catch {}
}
async function deleteExpense(e){
  const d = Object.assign({}, e, { is_deleted: true, updated_at: Date.now(), version: (e.version || 0) + 1, sync_status: "pending" });
  await put("expenses", d);
  const i = EXP.findIndex(x => x.expense_id === e.expense_id); if (i >= 0) EXP[i] = d;
  for (const rid of e.receipt_ids || []) { const r = await getOne("receipts", rid); if (r) await put("receipts", Object.assign(r, { is_deleted: true, blob: null, updated_at: Date.now(), sync_status: "pending" })); }
  changed(); toN8n(d);
}
let changeT = null;
function changed(){ clearTimeout(changeT); changeT = setTimeout(() => { pushWidget(); if (window.HunterSync) HunterSync.soon(); }, 1500); }
/* home-screen widget gets only the two totals (or nothing readable if you hide amounts) */
function pushWidget(){
  if (typeof NATIVE === "undefined" || !NATIVE || !ready) return;
  const t = totalsNow(), now = Date.now();
  hp("widgetUpdate", { day: ymd(now), month: ym(now), today: inr(t.today), monthTotal: inr(t.month), hide: !!SETTINGS.widget_hide }).catch(() => {});
}

/* ======================= categories that learn ======================= */
/* Every time you save "Swiggy" as Food, HUNTER remembers it for chat entries and Gmail/SMS suggestions. */
function learn(text, cat){
  const k = norm(text); if (!k || k.length > 60) return;
  const L = Object.assign({}, META.learn || {}); if (L[k] === cat) return;
  L[k] = cat; setMeta("learn", L);
}
function learned(text){
  const L = META.learn || {}, t = norm(text); if (!t) return null;
  if (L[t]) return L[t];
  let best = null;                                  // longest remembered phrase found inside the text
  for (const k of Object.keys(L)) if (k.length >= 3 && (" " + t + " ").includes(" " + k + " ") && (!best || k.length > best.length)) best = k;
  return best ? L[best] : null;
}

/* ======================= totals ======================= */
const sum = list => list.reduce((a, e) => a + e.amount, 0);
const inRange = (a, b) => live().filter(e => e.transaction_datetime >= a && e.transaction_datetime < b);
function byCat(list){
  const m = {}; list.forEach(e => m[e.category_id] = (m[e.category_id] || 0) + e.amount);
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}
function totalsNow(){
  const now = Date.now(), d0 = startOfDay(now), w0 = startOfWeek(now), m0 = startOfMonth(now);
  return { today: sum(inRange(d0, d0 + DAY)), week: sum(inRange(w0, w0 + 7 * DAY)), month: sum(inRange(m0, addMonths(m0, 1))) };
}

/* ======================= budgets & alerts (SRS 7) ======================= */
function budgetFor(cat){ return BUDGETS.find(b => !b.is_deleted && (b.category_id || null) === (cat || null) && (b.period_month === "*" || b.period_month === ym(Date.now()))); }
/* amt in paise; 0 removes the limit */
async function setBudget(cat, amt, old = budgetFor(cat)){
  if (!old && !amt) return;
  const b = old || { budget_id: uid(), category_id: cat || null, period_month: "*", created_at: Date.now(), version: 0 };
  Object.assign(b, { updated_at: Date.now(), version: (b.version || 0) + 1, is_deleted: !amt, sync_status: "pending" }); if (amt) b.amount_limit = amt;
  await put("budgets", b); if (!BUDGETS.includes(b)) BUDGETS.push(b);
  changed();
}
function budgetStatus(monthStart){
  const list = inRange(monthStart, addMonths(monthStart, 1)), out = [];
  for (const b of BUDGETS.filter(b => !b.is_deleted)){
    if (b.period_month !== "*" && b.period_month !== ym(monthStart)) continue;
    const spent = sum(b.category_id ? list.filter(e => e.category_id === b.category_id) : list);
    out.push({ b, spent, left: b.amount_limit - spent, pct: b.amount_limit ? spent / b.amount_limit : 0 });
  }
  return out.sort((a, b) => (a.b.category_id ? 1 : 0) - (b.b.category_id ? 1 : 0));
}
async function checkBudgets(e){
  if (!e || e.is_deleted || ym(e.transaction_datetime) !== ym(Date.now())) return;
  const sent = Object.assign({}, META.alertsSent || {}), month = ym(Date.now());
  for (const s of budgetStatus(startOfMonth(Date.now()))){
    if (s.b.category_id && s.b.category_id !== e.category_id) continue;
    const name = s.b.category_id ? catOf(s.b.category_id).category_name + " budget" : "Monthly budget";
    for (const [lvl, hit, msg] of [[100, s.pct >= 1, `${name} exceeded: ${inr(s.spent)} of ${inr(s.b.amount_limit)}.`],
                                    [80, s.pct >= 0.8 && s.pct < 1, `${name} 80% used: ${inr(s.spent)} of ${inr(s.b.amount_limit)}, ${inr(s.left)} left.`]]){
      const key = month + "|" + (s.b.category_id || "all") + "|" + lvl;
      if (hit && !sent[key]){
        sent[key] = Date.now();
        if (lvl === 100) sent[month + "|" + (s.b.category_id || "all") + "|80"] = sent[month + "|" + (s.b.category_id || "all") + "|80"] || Date.now();
        notify("Budget alert", msg);
      }
    }
  }
  await setMeta("alertsSent", sent);
}
function notify(title, text){
  if (typeof NATIVE !== "undefined" && NATIVE) hp("notify", { title, text }).catch(() => toast(text)); else toast(text);
}

/* ======================= savings suggestions ======================= */
/* Works on the spends already recorded here. Limits are the same ones as in Budgets.
   Income, savings goal and cut percentages are kept apart in localStorage: app.js leaves them out of the backup, and sync never sees them. */
const SAVE_KEY = "hunter.save";
let PLAN = Object.assign({ income: 0, goal: 0, cuts: {} }, LS.get(SAVE_KEY, {}));
const savePlan = () => LS.set(SAVE_KEY, PLAN);
/* starting guesses: share to cut, and how */
const TIPS = {
  rent: [0, "Hard to cut month to month. Compare local rents before you renew."],
  groceries: [10, "Plan the week's meals, shop from a list, and buy staples in bulk."],
  food: [30, "Swap a few orders a week for home-cooked meals and skip delivery fees."],
  travel: [15, "Combine trips, share rides, or use a monthly bus or metro pass."],
  fuel: [15, "Combine trips, keep tyres at the right pressure, and ride at a steady speed."],
  bills: [10, "Compare phone and internet plans, and cut standby and cooling use."],
  subs: [30, "Cancel anything you haven't used this month. Share family plans."],
  shopping: [25, "Wait 48 hours before buying anything that isn't essential."],
  electronics: [25, "Wait for a sale, and check repair or refurbished prices first."],
  fun: [25, "Set a weekly amount and look for free or off-peak options."],
  health: [0, "Don't cut care. Ask about generic medicines and insurance claims."],
  education: [0, "Look for used books, free courses and early-payment discounts."],
  loans: [0, "Pay on time, and clear the highest-interest balance first."],
  other: [20, "Move repeat items into a proper category so you can see them."]
};
const FIXED = /\b(rent|emi|loan|insurance|premium|school|college|tuition|hospital|medicines?)\b/;   // never suggest cutting these, whatever category they were saved in
function tipFor(id){
  if (TIPS[id]) return TIPS[id];
  const name = norm(catOf(id).category_name), like = Object.keys(SAME).find(k => SAME[k].test(name));
  return like ? TIPS[like] : FIXED.test(name) ? [0, "A fixed cost. Compare prices when it comes up for renewal."] : [10, "Set a monthly limit here, and check it before you spend."];
}
const cutFor = id => PLAN.cuts[id] ?? tipFor(id)[0];
const wholeRs = p => Math.round(p / 100) * 100;
function savings(m0){
  const list = inRange(m0, addMonths(m0, 1)), now = Object.fromEntries(byCat(list)), prev = Object.fromEntries(byCat(inRange(addMonths(m0, -1), m0)));
  const lim = {}; budgetStatus(m0).forEach(s => { if (s.b.category_id) lim[s.b.category_id] = s.b.amount_limit; });
  const rows = [...new Set([...Object.keys(now), ...Object.keys(prev), ...Object.keys(lim)])].map(id => {
    const spent = now[id] || 0, limit = lim[id] || 0, cut = cutFor(id);
    const fixed = cut ? sum(list.filter(e => e.category_id === id && FIXED.test(norm(e.description)))) : 0;
    return { id, spent, prev: prev[id] || 0, limit, cut, fixed, over: limit > 0 && spent > limit, save: wholeRs(Math.max((spent - fixed) * cut / 100, limit ? spent - limit : 0)) };
  }).sort((a, b) => b.save - a.save || b.spent - a.spent);
  return { rows, spent: sum(list), total: rows.reduce((a, r) => a + r.save, 0) };
}
/* Is the goal still within reach? */
function goalCheck(m0, s){
  if (!PLAN.income || !PLAN.goal) return ["", "Add your income and savings goal to see if you're on track."];
  if (PLAN.goal >= PLAN.income) return ["bad", "Your savings goal has to be less than your income."];
  const room = PLAN.income - PLAN.goal - s.spent, current = m0 === startOfMonth(Date.now());
  if (room >= 0){
    if (!current) return ["ok", `Goal met, with ${inr(wholeRs(room))} to spare.`];
    const d = new Date(), days = daysIn(d.getFullYear(), d.getMonth()) - d.getDate() + 1;
    return ["ok", `On track. You can still spend ${inr(wholeRs(room))} this month, about ${inr(wholeRs(room / days))} a day, and meet your goal.`];
  }
  const short = wholeRs(-room);
  return ["bad", `${inr(short)} short of your goal. ` + (s.total >= short ? "Making the cuts below would cover it." : `Even the cuts below would leave a gap of ${inr(short - s.total)}.`)];
}

/* ======================= recurring (SRS 6) ======================= */
function detectRecurring(){
  const since = addMonths(startOfMonth(Date.now()), -3), groups = {};
  live().filter(e => e.transaction_datetime >= since && !e.recurring_rule_id && e.description).forEach(e => {
    const k = norm(e.description) + "|" + e.category_id; (groups[k] = groups[k] || []).push(e);
  });
  const dismissed = META.recurringDismissed || {}, out = [];
  for (const [k, list] of Object.entries(groups)){
    if (dismissed[k] || RULES.some(r => !r.is_deleted && r.status !== "cancelled" && norm(r.description) + "|" + r.category_id === k)) continue;
    const months = {}; list.forEach(e => { const m = ym(e.transaction_datetime); (months[m] = months[m] || []).push(e); });
    const ms = Object.keys(months).sort(); if (ms.length < 2) continue;
    const firsts = ms.map(m => months[m].sort((a, b) => a.transaction_datetime - b.transaction_datetime)[0]);
    const amts = firsts.map(e => e.amount).sort((a, b) => a - b), med = amts[Math.floor(amts.length / 2)];
    if (!firsts.every(e => Math.abs(e.amount - med) <= med * 0.1)) continue;
    const days = firsts.map(e => new Date(e.transaction_datetime).getDate()).sort((a, b) => a - b), dmed = days[Math.floor(days.length / 2)];
    if (!days.every(d => Math.abs(d - dmed) <= 4)) continue;
    const conf = ms.length >= 3 ? "High" : "Medium";
    out.push({ key: k, description: firsts[firsts.length - 1].description, category_id: firsts[0].category_id, amount: med, due_day: dmed,
      dates: firsts.map(e => e.transaction_datetime), confidence: conf,
      reason: `${ms.length} months in a row, around day ${dmed}, amount within 10% of ${inr(med)}` });
  }
  return out;
}
async function saveRule(r){
  r.updated_at = Date.now(); r.version = (r.version || 0) + 1; r.sync_status = "pending";
  await put("rules", r);
  const i = RULES.findIndex(x => x.recurring_id === r.recurring_id); if (i >= 0) RULES[i] = r; else RULES.push(r);
  changed();
}
const periodOf = t => ym(t);
const nextPeriod = p => { const [y, m] = p.split("-").map(Number); return m === 12 ? (y + 1) + "-01" : y + "-" + pad(m + 1); };
const prevPeriod = p => { const [y, m] = p.split("-").map(Number); return m === 1 ? (y - 1) + "-12" : y + "-" + pad(m - 1); };
const dueAt = (p, day) => { const [y, m] = p.split("-").map(Number); return new Date(y, m - 1, Math.min(day, daysIn(y, m - 1)), 9, 0).getTime(); };
function nextDue(r){ let p = r.last_generated_period ? nextPeriod(r.last_generated_period) : periodOf(r.start_date); return dueAt(p, r.due_day); }

/** Creates each approved monthly expense once. The occurrence key (rule + month) makes repeats and retries harmless. */
let recurringBusy = false;
async function runRecurring(){
  if (recurringBusy || !ready) return; recurringBusy = true;
  try {
    const now = Date.now();
    for (const r of RULES.filter(r => !r.is_deleted && r.status === "active")){
      let p = r.last_generated_period ? nextPeriod(r.last_generated_period) : periodOf(r.start_date), changedRule = false;
      for (let guard = 0; guard < 36; guard++){
        const at = dueAt(p, r.due_day);
        if (at > now || (r.end_date && at > r.end_date)) break;
        if (at >= startOfDay(r.start_date)) await generateOccurrence(r, p);
        r.last_generated_period = p; changedRule = true; p = nextPeriod(p);
      }
      if (changedRule){ r.next_due_date = nextDue(r); await saveRule(r); }
    }
  } finally { recurringBusy = false; }
}
async function generateOccurrence(r, p){
  const key = r.recurring_id + ":" + p;
  if (EXP.some(e => e.occurrence_key === key)) return false;          // includes deleted ones: a removed occurrence stays removed
  await saveExpense({ amount: r.amount, category_id: r.category_id, description: r.description, notes: "Added automatically by a recurring rule",
    tags: ["recurring"], transaction_datetime: dueAt(p, r.due_day), source: "recurring", recurring_rule_id: r.recurring_id, occurrence_key: key }, null);
  return true;
}

/* ======================= Gmail / SMS suggestions ======================= */
const LEDGER_CAT = { Food: "food", Groceries: "groceries", Shopping: "shopping", Travel: "travel", Fuel: "fuel", "Bills & recharge": "bills", Entertainment: "fun" };
function suggestions(){
  const L = (window.HunterLedger && HunterLedger.list()) || [], dismissed = META.suggestDismissed || {};
  const used = new Set(EXP.map(e => e.source_ref).filter(Boolean)), since = startOfMonth(Date.now());   // this month only
  const cand = L.filter(t => t.type === "debit" && !t.cur && t.date >= since && !(t.ids || [t.id]).some(id => dismissed[id] || used.has(id)) && t.amount > 0);
  /* skip payments you already logged another way (typed, voice, receipt): each logged expense covers one bank payment, the closest in time */
  const allIds = new Set(L.flatMap(t => t.ids || [t.id]));
  const pool = live().filter(e => !(e.source_ref && allIds.has(e.source_ref)) && e.transaction_datetime >= since - DAY);
  const covered = new Set();
  for (const t of cand.slice().sort((x, y) => x.date - y.date)){
    let best = null, gap = DAY + 1;
    for (const e of pool){ const g = Math.abs(e.transaction_datetime - t.date); if (!covered.has(e) && Math.abs(e.amount - Math.round(t.amount * 100)) <= 100 && g < gap){ best = e; gap = g; } }
    if (best){ covered.add(best); t._logged = true; } else t._logged = false;
  }
  return cand.filter(t => !t._logged)
    .slice(0, 40).map(t => ({ t, category_id: learned(t.merchant) || learned(t.platform) ||
      (/croma|reliance digital|apple|samsung|vijay sales/i.test(t.platform + " " + t.merchant) ? "electronics" : ownCat(LEDGER_CAT[t.cat] || "other")) }));
}

/* expenses that look like the same payment saved twice (usually once from Gmail, once from SMS) */
function dupPairs(){
  const ok = META.dupOk || {}, list = live().slice().sort((a, b) => a.transaction_datetime - b.transaction_datetime), out = [], used = new Set();
  for (let i = 0; i < list.length; i++){
    const a = list[i]; if (used.has(a.expense_id)) continue;
    for (let j = i + 1; j < list.length && list[j].transaction_datetime - a.transaction_datetime <= DAY; j++){
      const b = list[j]; if (used.has(b.expense_id) || Math.abs(a.amount - b.amount) > 100) continue;
      const auto = x => x.source === "sms" || x.source === "gmail";
      if (!(auto(a) || auto(b)) || a.source === "recurring" || b.source === "recurring") continue;
      if (a.source === b.source && !(a.source_ref && a.source_ref === b.source_ref)) continue;   // same source: only if it's the very same message saved twice
      const key = [a.expense_id, b.expense_id].sort().join("|"); if (ok[key]) continue;
      out.push({ a, b, key }); used.add(a.expense_id); used.add(b.expense_id); break;
    }
  }
  return out.reverse();
}
function dupView(){
  const d = dupPairs();
  return `<div class="sub">Each pair has the same amount within a day, and at least one came from Gmail or SMS. Delete the extra copy, or keep both if they really were two payments.</div>
    ${d.length ? d.map(p => `<div class="card" style="margin-top:10px;padding:10px">${[p.a, p.b].map(e => rowHtml(e) + `<div class="inline" style="margin:4px 0 8px"><button class="chipb" data-xdupdel="${e$(e.expense_id)}">Delete this copy</button></div>`).join("")}
      <button class="chipb" data-xdupok="${e$(p.key)}">Keep both: not a duplicate</button></div>`).join("") : '<div class="xp-empty">No duplicates found.</div>'}`;
}

/* ======================= chat & voice entry ======================= */
/* "spent 150 on petrol", "lunch 220", "paid ₹499 for netflix", "auto 80 yesterday", "petrol ka 500 kharcha" */
/* a built-in category may be missing because you made your own, such as Medical for Health */
const ownCat = id => !id || CATS.some(c => c.category_id === id) ? id : (CATS.find(c => c.custom && SAME[id] && SAME[id].test(norm(c.category_name))) || { category_id: "other" }).category_id;
const KW = [
  ["loans", /\b(emi|loan|credit card)\b/],
  ["subs", /\b(netflix|hotstar|spotify|prime video|youtube premium|zee5|sonyliv|subscription)\b/],
  ["fun", /\b(movies?|cinema|concert|bookmyshow|pvr|inox)\b/],
  ["health", /\b(doctor|hospital|clinic|medicines?|pharmacy|medical|dentist|apollo)\b/],
  ["fuel", /\b(petrol|diesel|fuel|cng|bunk|pump)\b/],
  ["food", /\b(lunch|dinner|breakfast|snacks?|tea|chai|coffee|food|meal|swiggy|zomato|biryani|pizza|burger|restaurant|hotel|juice|dosa|idli|tiffin|canteen)\b/],
  ["travel", /\b(uber|ola|rapido|auto|cab|taxi|bus|train|metro|flight|ticket|toll|parking|travel|fastag)\b/],
  ["groceries", /\b(grocer(y|ies)|vegetables?|veggies|fruits?|milk|dmart|bigbasket|blinkit|zepto|instamart|kirana|rice|atta|sabzi)\b/],
  ["electronics", /\b(phone|mobile|laptop|charger|cable|headphones?|earphones?|earbuds|mouse|keyboard|tv|electronics?|gadget)\b/],
  ["shopping", /\b(amazon|flipkart|myntra|ajio|meesho|clothes|shirt|shoes|jeans|shopping|dress|bag)\b/],
  ["rent", /\brent\b/],
  ["bills", /\b(bills?|electricity|current|bescom|water|gas|cylinder|recharge|wifi|broadband|internet|jio|airtel|vi|bsnl|dth|tata ?play|insurance|premium|maintenance)\b/],
  ["education", /\b(school|college|tuition|course|exam|books?)\b/]
];
const VERB = /\b(spent|spend|paid|pay|expense|kharcha?|kharchi|bought|purchase[ds]?)\b/;
function parseExpense(text){
  const raw = String(text || "").trim(), t = raw.toLowerCase();
  if (!t || t.length > 120 || /\?$/.test(t) || /^(remind|call|sms|send|text|message|set|show|open|what|how|why|who|when|where|is|are|can|could|tell)\b/.test(t)) return null;
  if (/\b(at|by|in|after)\s+\d|\d\s*(am|pm|:\d|min|mins|minutes?|hours?|hrs?|km|kg|g|ml|l|%|th|st|nd|rd)\b/.test(t)) return null;
  const nums = [...t.matchAll(/(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?\s*(?:₹|rs\.?|rupees?|\/-)?/g)];
  if (nums.length !== 1) return null;
  const amount = toPaise(nums[0][1].replace(/,/g, "") + (nums[0][2] ? "." + nums[0][2] : ""));
  if (!(amount >= 100)) return null;                          // at least ₹1
  const words = t.replace(nums[0][0], " ").split(/\s+/).filter(Boolean);
  const hasVerb = VERB.test(t), kwCat = ownCat((KW.find(([, re]) => re.test(t)) || [])[0]);
  const learnedCat = learned(t.replace(nums[0][0], " "));
  const rest = norm(t.replace(nums[0][0], " "));
  const named = CATS.filter(c => c.is_active && c.category_id !== "other").find(c => rest.split(" ").some(w => w.length > 2 && norm(c.category_name).split(" ").includes(w)) || rest === norm(c.category_name));
  if (!hasVerb && !(words.length <= 4 && (kwCat || learnedCat || named))) return null;
  const when = /\byesterday\b|\bkal\b|\bninna\b|\bnenna\b/.test(t) ? Date.now() - DAY : Date.now();
  let desc = raw.replace(nums[0][0].trim(), " ")
    .replace(/\b(spent|spend|paid|pay|expense|add|kharcha?|kharchi|bought|purchased?|on|for|of|ka|ki|ke|rs\.?|rupees?|inr|today|yesterday|kal|ninna|nenna|i|my|a|an|the)\b/gi, " ")
    .replace(/[₹\/-]+/g, " ").replace(/\s+/g, " ").trim();
  const nameCat = (CATS.find(c => norm(desc) === norm(c.category_name) || norm(desc) === c.category_id) || {}).category_id;
  const category_id = learnedCat || nameCat || (named && named.custom ? named.category_id : null) || kwCat || (named && named.category_id) || "other";
  if (!desc || nameCat) desc = desc || catOf(category_id).category_name;
  desc = desc.replace(/\b\w/g, c => c.toUpperCase()).slice(0, 80);
  return { amount, category_id, description: desc, transaction_datetime: when };
}
async function expenseFromChat(text, voice){
  if (!ready) return false;
  const p = parseExpense(text); if (!p) return false;
  const e = await saveExpense(Object.assign({ source: "chat" }, p), null);
  const c = catOf(e.category_id);
  phoneOut(text, `💰 Saved <b>${inr(e.amount)}</b> · ${c.icon} ${e$(c.category_name)} · ${e$(e.description)}${e.transaction_datetime < startOfDay(Date.now()) ? " · yesterday" : ""}
    <div class="meta"><button data-xu="${e$(e.expense_id)}">Undo</button><button data-xe="${e$(e.expense_id)}">Edit</button><button data-xg>Open Expenses</button></div>`,
    voice ? `Saved ${Math.round(e.amount / 100)} rupees for ${c.category_name}.` : null);
  return true;
}
document.getElementById("msgs").addEventListener("click", async ev => {
  const u = ev.target.closest("[data-xu]"), ed = ev.target.closest("[data-xe]"), g = ev.target.closest("[data-xg]");
  if (u){ const e = EXP.find(x => x.expense_id === u.dataset.xu && !x.is_deleted); if (e){ await deleteExpense(e); u.parentNode.textContent = "Removed."; toast("Expense removed"); } }
  if (ed){ const e = EXP.find(x => x.expense_id === ed.dataset.xe && !x.is_deleted); if (e) openSheet(e); }
  if (g){ document.querySelector('nav button[data-v="toolsView"]').click(); view.tab = "home"; openPanel("expenses"); }
});

/* ======================= reading receipts & payment screenshots ======================= */
const NUM = /(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/gi;
function readReceipt(text){
  const lines = String(text || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const val = s => toPaise(s.replace(/[₹,\s]|rs\.?|inr/gi, ""));
  let amount = 0, how = "";
  // 1. UPI / payment apps: "₹150", "Paid ₹150 to X", "Rs. 150.00 debited"
  const upi = String(text).match(/(?:paid|sent|debited|payment of|amount)\s*(?:of)?\s*(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i) || String(text).match(/₹\s*([\d,]+(?:\.\d{1,2})?)/);
  // 2. receipts: the number on a "total" line (largest if several)
  const totals = [];
  lines.forEach((l, i) => {
    if (!/(grand\s*total|net\s*(amount|payable|total)|total\s*(amount|payable|due)?|amount\s*(paid|payable|due)|to\s*pay|bill\s*amount|you\s*paid)/i.test(l) || /sub\s*-?\s*total|total\s*(qty|items?|savings?|discount|tax|gst)/i.test(l)) return;
    const here = [...l.matchAll(NUM)].map(m => val(m[0])).filter(v => v > 0);
    const next = i + 1 < lines.length ? [...lines[i + 1].matchAll(NUM)].map(m => val(m[0])).filter(v => v > 0) : [];
    const v = (here.length ? here : next).pop(); if (v) totals.push(v);
  });
  if (totals.length){ amount = Math.max(...totals); how = "total line"; }
  else if (upi){ amount = val(upi[1]); how = "payment amount"; }
  else {
    const cands = [...String(text).matchAll(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)|\b(\d{1,3}(?:,\d{3})*\.\d{2})\b/gi)].map(m => val(m[1] || m[2])).filter(v => v > 0 && v < 1e9);
    if (cands.length){ amount = Math.max(...cands); how = "largest amount"; }
  }
  // merchant: "Paid to X" / "To X" in payment apps, else the first line that looks like a name
  let merchant = ((String(text).match(/(?:paid to|sent to|payment to|to:?)\s+([A-Za-z][A-Za-z0-9&.' -]{2,40})/i) || [])[1] || "").trim();
  if (!merchant) merchant = (lines.find(l => /[a-z]{3}/i.test(l) && !/\d{6,}|tax|invoice|gst|bill|receipt|date|time|cash|total|thank|welcome|phone|tel|www|@|road|street|nagar|layout|cross|main|ltd|pvt/i.test(l) && l.length <= 40) || "").trim();
  merchant = merchant.replace(/^vpa\s+/i, "").replace(/@\S*/, "").replace(/\s+(on|via|using|from)\b.*$/i, "").trim();
  if (merchant === merchant.toUpperCase()) merchant = merchant.toLowerCase();
  merchant = merchant.replace(/\b\w/g, c => c.toUpperCase()).slice(0, 60);
  return { amount: amount > 0 && amount < 1e9 ? amount : 0, merchant, how };
}
async function ocrBlob(blob){
  if (typeof NATIVE === "undefined" || !NATIVE) return null;
  const b64 = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(",")[1] || ""); fr.readAsDataURL(blob); });
  const res = await hp("ocr", { data: b64 });
  return Object.assign(readReceipt(res.text), { text: res.text });
}

/* ======================= receipts (SRS 12) ======================= */
const RECEIPT_MAX_IN = 15 * 1024 * 1024;
async function compressImage(file){
  if (file.size > RECEIPT_MAX_IN) throw new Error("That photo is over 15 MB.");
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type || "image/jpeg")) throw new Error("Receipts must be photos (JPG, PNG or WebP).");
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return await new Promise(r => c.toBlob(r, "image/jpeg", 0.72));
}
async function addReceipt(expenseId, blob){
  const r = { receipt_id: uid(), expense_id: expenseId, blob, mime_type: "image/jpeg", file_size: blob.size, created_at: Date.now(), updated_at: Date.now(),
    version: 1, is_deleted: false, sync_status: "pending", remote_object_key: null };
  await put("receipts", r); changed(); return r;
}

/* ======================= UI ======================= */
document.head.insertAdjacentHTML("beforeend", `<style>
#xp{--x1:#A8651E;--x2:#6B777C}
:root[data-theme="dark"] #xp{--x1:#E09A52;--x2:#8E9BA0}
.xp-tabs{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:2px 0 12px;margin:0 -2px}
.xp-tabs button{flex:0 0 auto}
.xp-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.xp-tile{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:11px 12px}
.xp-tile .k{font-size:12.5px;color:var(--muted)}.xp-tile .v{font:700 19px var(--head);margin-top:3px;font-variant-numeric:tabular-nums}
.xp-add{width:100%;margin:12px 0 4px;min-height:48px;font-size:16px}
.xp-h{font:700 15px var(--head);margin:16px 0 6px;display:flex;align-items:center;justify-content:space-between;gap:8px}
.xp-h small{font:400 12.5px var(--body,inherit);color:var(--muted)}
.xp-row{display:grid;grid-template-columns:auto 1fr auto;gap:2px 10px;align-items:center;padding:10px 0;border-bottom:1px solid var(--line);width:100%;background:none;border-left:0;border-right:0;border-top:0;color:var(--text);font:inherit;text-align:left}
.xp-row .ic{font-size:20px;width:30px;text-align:center;grid-row:span 2}
.xp-row b{font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.xp-row .v{font-weight:700;font-variant-numeric:tabular-nums;text-align:right}
.xp-row .s{font-size:12px;color:var(--muted);grid-column:2/-1;display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.xp-badge{font-size:11px;padding:1px 7px;border-radius:99px;background:var(--soft);color:var(--text)}
.xp-bar{display:grid;grid-template-columns:120px 1fr 78px;gap:8px;align-items:center;padding:5px 0;font-size:13.5px}
.xp-bar .t{height:12px;background:var(--panel2);border-radius:0 6px 6px 0;overflow:hidden}.xp-bar .t i{display:block;height:100%;background:var(--x1);border-radius:0 6px 6px 0}
.xp-bar .a{text-align:right;font-variant-numeric:tabular-nums}
.xp-cols{display:flex;align-items:flex-end;gap:3px;height:120px;border-bottom:1px solid var(--line)}
.xp-cols button{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;background:none;border:0;padding:0}
.xp-cols i{display:block;width:100%;background:var(--x1);border-radius:3px 3px 0 0;min-height:1px}
.xp-cols i.prev{background:var(--x2)}
.xp-cols2{display:flex;align-items:flex-end;gap:1px;flex:1;height:100%}
.xp-xl{display:flex;gap:3px;font-size:11px;color:var(--muted);padding-top:4px}.xp-xl span{flex:1;text-align:center}
.xp-cap{font-size:13px;color:var(--muted);min-height:18px;margin-top:6px}
.xp-legend{display:flex;gap:14px;font-size:12.5px;color:var(--muted);margin:4px 0}.xp-legend span{display:flex;gap:6px;align-items:center}
.xp-sw{width:10px;height:10px;border-radius:3px;display:inline-block}
.xp-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
.xp-cal .hd{font-size:11.5px;color:var(--muted);text-align:center;padding:4px 0}
.xp-cal button{aspect-ratio:1/1.05;border:1px solid var(--line);background:var(--panel);border-radius:10px;color:var(--text);font:inherit;padding:4px 2px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;min-width:0}
.xp-cal button .d{font-size:13px}.xp-cal button .t{font-size:10.5px;font-weight:700;color:var(--x1);white-space:nowrap}
.xp-cal button.has{border-color:var(--x1)}.xp-cal button.today{outline:2px solid var(--brand);outline-offset:-2px}.xp-cal button.sel{background:var(--soft)}
.xp-cal button.blank{visibility:hidden}
.xp-nav{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
.xp-nav b{font:700 15px var(--head)}.xp-nav button{min-width:44px;min-height:40px}
.xp-meter{height:10px;background:var(--panel2);border-radius:6px;overflow:hidden;margin:6px 0 2px}.xp-meter i{display:block;height:100%;background:var(--ok)}
.xp-meter i.w{background:var(--warn)}.xp-meter i.b{background:var(--bad)}
.xp-sheet{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:50;display:flex;align-items:flex-end}
.xp-sheet>div{background:var(--bg);width:100%;max-height:92vh;overflow-y:auto;border-radius:22px 22px 0 0;padding:16px 16px calc(18px + env(safe-area-inset-bottom))}
.xp-sheet label{display:block;font-size:13px;color:var(--muted);margin:12px 0 4px}
.xp-sheet input,.xp-sheet textarea,.xp-sheet select{width:100%;box-sizing:border-box;padding:11px 12px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--text);font:inherit}
.xp-amt{font:700 30px var(--head)!important;text-align:center}
.xp-chips{display:flex;flex-wrap:wrap;gap:6px}.xp-chips .chipb{min-height:40px}
.xp-err{color:var(--bad);font-size:13.5px;min-height:18px;margin-top:8px}
.xp-thumb{width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid var(--line)}
.xp-filters{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}.xp-filters input,.xp-filters select{padding:9px 11px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--text);font:inherit;min-height:40px}
.xp-filters input[type=search]{flex:1 1 100%}
.xp-filters select{flex:1 1 40%}.xp-dl{flex:1 1 40%;display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--muted)}.xp-dl input{width:100%;box-sizing:border-box}
.xp-chk{display:flex;gap:10px;align-items:center;font-size:14.5px;color:var(--text);min-height:44px}.xp-chk input{width:22px!important;height:22px;min-height:0!important;padding:0!important;flex:0 0 22px}
.xp-sync{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--muted)}
.xp-empty{padding:18px;border:1px dashed var(--line);border-radius:14px;color:var(--muted);text-align:center;font-size:14px}
.xp-tbl{width:100%;border-collapse:collapse;font-size:13.5px}.xp-tbl td,.xp-tbl th{padding:6px 4px;border-bottom:1px solid var(--line);text-align:left}.xp-tbl td.n,.xp-tbl th.n{text-align:right;font-variant-numeric:tabular-nums}
</style>`);

let view = { tab: "home", more: false, q: "", cat: "", from: "", to: "", tag: "", show: 60, calMonth: null, calDay: null, wk: 0, mo: 0, sv: 0, lm: null };   // lm: Ledger month on screen (null = this month)
const TABS = [["home", "Overview"], ["save", "Save money"], ["ledger", "Ledger"], ["calendar", "Calendar"], ["reports", "Reports"], ["budgets", "Budgets"], ["recurring", "Recurring"], ["more", "Export & sync"]];

function shell(inner){
  return backBtn + `<div class="panel" id="xp"><h2>Expenses</h2>
    ${view.tab === "home" ? `<div class="jx"><div>${monthName(startOfMonth(Date.now()))}</div><div class="jbig">${inr(totalsNow().month)}</div></div>` : ""}
    ${view.tab === "save" && ready ? `<div class="jx"><div>${view.sv ? "You could have saved" : "You could save"}</div><div class="jbig">${inr(savings(addMonths(startOfMonth(Date.now()), view.sv)).total)}</div></div>` : ""}
    <div class="xp-tabs">${TABS.map(([k, l]) => `<button class="chipb ${view.tab === k ? "on" : ""}" data-xtab="${k}">${l}</button>`).join("")}</div>
    ${inner}</div>`;
}
function rowHtml(e){
  const c = catOf(e.category_id);
  const badges = [e.source === "recurring" ? '<span class="xp-badge">Auto · recurring</span>' : "", e.source === "gmail" || e.source === "sms" ? `<span class="xp-badge">From ${e.source === "sms" ? "SMS" : "Gmail"}</span>` : "",
    (e.receipt_ids || []).length ? '<span class="xp-badge">🧾 receipt</span>' : "", e.sync_status === "error" ? '<span class="xp-badge" style="color:var(--bad)">sync error</span>' : ""].join("");
  return `<button class="xp-row" data-xopen="${e$(e.expense_id)}"><span class="ic" aria-hidden="true">${c.icon}</span>
    <b>${e$(e.description || c.category_name)}</b><span class="v">${inr(e.amount)}</span>
    <span class="s">${e$(c.category_name)} · ${fmtDay(e.transaction_datetime)} ${fmtTime(e.transaction_datetime)}${PAY[e.pay_by] ? " · " + PAY[e.pay_by] : ""}${(e.tags || []).map(t => ` · #${e$(t)}`).join("")} ${badges}</span></button>`;
}
function catBars(list, total){
  const rows = byCat(list); if (!rows.length) return '<div class="xp-empty">No spending in this period.</div>';
  const max = rows[0][1];
  return rows.map(([k, v]) => `<div class="xp-bar"><span>${catOf(k).icon} ${e$(catOf(k).category_name)}</span><span class="t"><i style="width:${Math.max(2, v / max * 100)}%"></i></span><span class="a">${inr(v)}${total ? ` <small style="color:var(--muted)">${Math.round(v / total * 100)}%</small>` : ""}</span></div>`).join("");
}
function colChart(values, labels, prev){
  const max = Math.max(1, ...values, ...(prev || []));
  return `<div class="xp-cols">${values.map((v, i) => `<button data-xcap="${e$(labels[i].full)}: ${inr(v)}${prev ? " · before " + inr(prev[i]) : ""}" aria-label="${e$(labels[i].full)} ${inr(v)}">
      ${prev ? `<span class="xp-cols2"><i class="prev" style="height:${prev[i] / max * 100}%"></i><i style="height:${v / max * 100}%"></i></span>` : `<i style="height:${v / max * 100}%"></i>`}</button>`).join("")}</div>
    <div class="xp-xl">${labels.map(l => `<span>${e$(l.short)}</span>`).join("")}</div><div class="xp-cap" id="xpCap">Tap a bar for its total.</div>`;
}
function pctChange(now, before){
  if (!before) return now ? "new this period" : "no change";
  const p = Math.round((now - before) / before * 100);
  return p === 0 ? "same as before" : `${p > 0 ? "▲" : "▼"} ${Math.abs(p)}% vs before (${inr(before)})`;
}

/* ---------- Overview ---------- */
function homeView(){
  const t = totalsNow(), m0 = startOfMonth(Date.now()), month = inRange(m0, addMonths(m0, 1));
  const recent = live().sort((a, b) => b.transaction_datetime - a.transaction_datetime).slice(0, 5);
  const sug = suggestions(), det = detectRecurring(), bud = budgetStatus(m0).find(s => !s.b.category_id);
  const cats = byCat(month), top = cats.slice(0, cats.length > 5 ? 4 : 5).map(([k, v]) => [catOf(k).category_name, v, inr(v)]);
  if (cats.length > 5){ const o = cats.slice(4).reduce((s, c) => s + c[1], 0); top.push(["Other", o, inr(o)]); }
  let html = `<div class="xp-now"><span>Today <b>${inr(t.today)}</b></span><span>This week <b>${inr(t.week)}</b></span></div>
    ${HunterArt.blocks(top)}
    ${bud ? `<div class="sub" style="margin-top:8px">Monthly budget: ${inr(bud.spent)} of ${inr(bud.b.amount_limit)} · <b style="color:${bud.pct >= 1 ? "var(--bad)" : bud.pct >= .8 ? "var(--warn)" : "var(--ok)"}">${bud.left >= 0 ? inr(bud.left) + " left" : inr(-bud.left) + " over"}</b></div>` : ""}
    <button class="btn primary xp-add" data-xadd>＋ Add expense</button>
    ${saveLine(m0)}
    ${syncLine()}`;
  const dups = dupPairs();
  if (dups.length) html += `<div class="xp-h">Possible duplicates <small>${dups.length}</small></div><button class="chipb" data-xtab="dups">Review ${dups.length} pair${dups.length > 1 ? "s" : ""}</button>`;
  if (sug.length) html += `<div class="xp-h">From Gmail & SMS <small>${sug.length} to review</small></div>
    ${sug.slice(0, 3).map(s => `<div class="xp-row" style="cursor:default"><span class="ic" aria-hidden="true">${catOf(s.category_id).icon}</span><b>${e$(s.t.merchant)}</b><span class="v">₹${Math.round(s.t.amount).toLocaleString("en-IN")}</span>
      <span class="s">${fmtDay(s.t.date)} · ${e$(s.t.src)} · ${e$(catOf(s.category_id).category_name)}?
      <button class="chipb" data-xsadd="${e$(s.t.id)}">Add</button><button class="chipb" data-xsno="${e$(s.t.id)}">Not an expense</button></span></div>`).join("")}
    ${sug.length > 3 ? `<button class="chipb" data-xtab="suggest" style="margin-top:8px">Review all ${sug.length}</button>` : ""}`;
  if (det.length) html += `<div class="xp-h">Possible monthly payments <small>needs your OK</small></div><button class="chipb" data-xtab="recurring">Review ${det.length} suggestion${det.length > 1 ? "s" : ""}</button>`;
  html += `<div class="xp-h">Recent <button class="chipb" data-xtab="ledger">Ledger</button></div>
    ${recent.length ? recent.map(rowHtml).join("") : '<div class="xp-empty">No expenses yet. Tap <b>Add expense</b> to record your first one.</div>'}
    ${cats.length > 5 ? `<div class="xp-h">This month by category <small>${inr(t.month)}</small></div>${catBars(month, t.month)}` : ""}`;
  html += view.more ? detailHtml() : `<button class="chipb" data-xmore style="margin-top:12px">Show detailed analytics</button>`;
  return html;
}
function detailHtml(){
  const m0 = startOfMonth(Date.now()), y = new Date(m0).getFullYear(), mo = new Date(m0).getMonth(), n = daysIn(y, mo);
  const vals = [], labels = [];
  for (let d = 1; d <= n; d++){ const a = new Date(y, mo, d).getTime(); vals.push(sum(inRange(a, a + DAY))); labels.push({ short: d % 5 === 1 ? String(d) : "", full: fmtDate(a) }); }
  const p0 = addMonths(m0, -1), cur = byCat(inRange(m0, addMonths(m0, 1))), prev = Object.fromEntries(byCat(inRange(p0, m0)));
  return `<div class="xp-h">Daily totals · ${monthName(m0)}</div>${colChart(vals, labels)}
    <div class="xp-h">Compared with ${monthName(p0)}</div>
    <table class="xp-tbl"><tr><th>Category</th><th class="n">This month</th><th class="n">Last month</th></tr>
    ${cur.map(([k, v]) => `<tr><td>${e$(catOf(k).category_name)}</td><td class="n">${inr(v)}</td><td class="n">${inr(prev[k] || 0)}</td></tr>`).join("") || '<tr><td colspan="3">No spending yet this month.</td></tr>'}</table>
    <button class="chipb" data-xmore style="margin-top:12px">Hide details</button>`;
}

/* ---------- Ledger (SRS 4) ---------- */
function filtered(){
  const q = norm(view.q), from = view.from ? new Date(view.from + "T00:00").getTime() : 0, to = view.to ? new Date(view.to + "T00:00").getTime() + DAY : Infinity;
  return live().filter(e => (!view.cat || e.category_id === view.cat) && e.transaction_datetime >= from && e.transaction_datetime < to
    && (!view.tag || (e.tags || []).includes(view.tag))
    && (!q || norm([e.description, e.notes, (e.tags || []).join(" "), PAY[e.pay_by], catOf(e.category_id).category_name].join(" ")).includes(q)))
    .sort((a, b) => b.transaction_datetime - a.transaction_datetime);
}
function ledgerView(){
  const byDates = !!(view.from || view.to), m0 = view.lm || startOfMonth(Date.now()), thisM = startOfMonth(Date.now());
  const list = byDates ? filtered() : filtered().filter(e => e.transaction_datetime >= m0 && e.transaction_datetime < addMonths(m0, 1));
  const tags = [...new Set(live().flatMap(e => e.tags || []))].sort();
  let html = (byDates ? "" : `<div class="xp-nav"><button class="chipb" data-xlm="-1" aria-label="Previous month">‹</button><b>${monthName(m0)} · ${inr(sum(list))}</b><button class="chipb" data-xlm="1" aria-label="Next month" ${m0 >= thisM ? "disabled" : ""}>›</button></div>`) + `<div class="xp-filters">
      <input type="search" id="xq" placeholder="Search description, notes, tags" value="${e$(view.q)}" aria-label="Search expenses">
      <select id="xcat" aria-label="Category"><option value="">All categories</option>${CATS.map(c => `<option value="${c.category_id}" ${view.cat === c.category_id ? "selected" : ""}>${e$(c.category_name)}</option>`).join("")}</select>
      ${tags.length ? `<select id="xtag" aria-label="Tag"><option value="">All tags</option>${tags.map(t => `<option ${view.tag === t ? "selected" : ""}>${e$(t)}</option>`).join("")}</select>` : ""}
      <label class="xp-dl">From<input type="date" id="xfrom" value="${e$(view.from)}"></label><label class="xp-dl">To<input type="date" id="xto" value="${e$(view.to)}"></label>
    </div><div class="sub">${list.length} expense${list.length === 1 ? "" : "s"}${byDates ? "" : " in " + monthName(m0)} · ${inr(sum(list))}${view.q || view.cat || view.tag || view.from || view.to ? ' · <button class="chipb" data-xclear>Clear filters</button>' : ""}</div>`;
  if (!list.length) return html + `<div class="xp-empty" style="margin-top:10px">${byDates || view.q || view.cat || view.tag ? "Nothing matches." : "No expenses in " + monthName(m0) + "."}</div>`;
  let day = "";
  for (const e of list.slice(0, view.show)){
    const d = ymd(e.transaction_datetime);
    if (d !== day){ day = d; const dt = sum(list.filter(x => ymd(x.transaction_datetime) === d)); html += `<div class="xp-h" style="font-size:13px;margin:14px 0 0">${fmtDay(e.transaction_datetime)}<small>${inr(dt)}</small></div>`; }
    html += rowHtml(e);
  }
  if (list.length > view.show) html += `<button class="chipb" data-xshow style="margin-top:10px">Show more</button>`;
  return html;
}

/* ---------- Calendar (SRS 9) ---------- */
function calendarView(){
  const m0 = view.calMonth || startOfMonth(Date.now()), d = new Date(m0), y = d.getFullYear(), mo = d.getMonth(), n = daysIn(y, mo);
  const lead = (d.getDay() - weekStartDay() + 7) % 7, names = [];
  for (let i = 0; i < 7; i++) names.push(new Date(2024, 0, 7 + ((weekStartDay() + i) % 7)).toLocaleDateString([], { weekday: "narrow" }));
  const month = inRange(m0, addMonths(m0, 1));
  let cells = "";
  for (let i = 0; i < lead; i++) cells += '<button class="blank" tabindex="-1" aria-hidden="true"></button>';
  for (let i = 1; i <= n; i++){
    const a = new Date(y, mo, i).getTime(), t = sum(month.filter(e => e.transaction_datetime >= a && e.transaction_datetime < a + DAY));
    cells += `<button class="${t ? "has" : ""} ${ymd(a) === ymd(Date.now()) ? "today" : ""} ${view.calDay === a ? "sel" : ""}" data-xday="${a}" aria-label="${fmtDate(a)}${t ? ", " + inr(t) : ", no expenses"}"><span class="d">${i}</span><span class="t">${t ? inrShort(t) : ""}</span></button>`;
  }
  let html = `<div class="xp-nav"><button class="chipb" data-xcal="-1" aria-label="Previous month">‹</button><b>${monthName(m0)} · ${inr(sum(month))}</b><button class="chipb" data-xcal="1" aria-label="Next month">›</button></div>
    <div class="xp-cal">${names.map(x => `<span class="hd">${x}</span>`).join("")}${cells}</div>`;
  if (view.calDay){
    const list = inRange(view.calDay, view.calDay + DAY).sort((a, b) => a.transaction_datetime - b.transaction_datetime);
    html += `<div class="xp-h">${fmtDay(view.calDay)}<small>${inr(sum(list))}</small></div>${list.length ? list.map(rowHtml).join("") : '<div class="xp-empty">No expenses on this day.</div>'}
      <button class="chipb" data-xadd-day="${view.calDay}" style="margin-top:10px">＋ Add on this day</button>`;
  }
  return html;
}

/* ---------- Reports (SRS 8) ---------- */
function reportsView(){
  const w0 = startOfWeek(Date.now()) + view.wk * 7 * DAY, pw = w0 - 7 * DAY;
  const wl = inRange(w0, w0 + 7 * DAY), pl = inRange(pw, w0);
  const wv = [], wp = [], wlab = [];
  for (let i = 0; i < 7; i++){ const a = w0 + i * DAY; wv.push(sum(inRange(a, a + DAY))); wp.push(sum(inRange(pw + i * DAY, pw + (i + 1) * DAY))); wlab.push({ short: new Date(a).toLocaleDateString([], { weekday: "narrow" }), full: fmtDay(a) }); }
  const m0 = addMonths(startOfMonth(Date.now()), view.mo), p0 = addMonths(m0, -1), ml = inRange(m0, addMonths(m0, 1)), mt = sum(ml), pt = sum(inRange(p0, m0));
  const cats = byCat(ml), y = new Date(m0).getFullYear(), mo = new Date(m0).getMonth(), n = daysIn(y, mo), mv = [], mlab = [];
  for (let d = 1; d <= n; d++){ const a = new Date(y, mo, d).getTime(); mv.push(sum(inRange(a, a + DAY))); mlab.push({ short: d % 5 === 1 ? String(d) : "", full: fmtDate(a) }); }
  const bud = budgetStatus(m0);
  return `<div class="xp-nav"><button class="chipb" data-xwk="-1" aria-label="Previous week">‹</button><b>Week of ${fmtDate(w0)}</b><button class="chipb" data-xwk="1" aria-label="Next week" ${view.wk >= 0 ? "disabled" : ""}>›</button></div>
    <div class="xp-tiles" style="grid-template-columns:1fr 1fr"><div class="xp-tile"><div class="k">Week total</div><div class="v">${inr(sum(wl))}</div></div>
      <div class="xp-tile"><div class="k">Previous week</div><div class="v">${inr(sum(pl))}</div></div></div>
    <div class="sub" style="margin:6px 0">${pctChange(sum(wl), sum(pl))}</div>
    <div class="xp-legend"><span><i class="xp-sw" style="background:var(--x2)"></i>Previous week</span><span><i class="xp-sw" style="background:var(--x1)"></i>This week</span></div>
    ${colChart(wv, wlab, wp)}
    <div class="xp-h">Week by category</div>${catBars(wl, sum(wl))}
    <div class="xp-nav" style="margin-top:24px"><button class="chipb" data-xmo="-1" aria-label="Previous month">‹</button><b>${monthName(m0)}</b><button class="chipb" data-xmo="1" aria-label="Next month" ${view.mo >= 0 ? "disabled" : ""}>›</button></div>
    <div class="xp-tiles" style="grid-template-columns:1fr 1fr"><div class="xp-tile"><div class="k">Month total</div><div class="v">${inr(mt)}</div></div>
      <div class="xp-tile"><div class="k">Highest category</div><div class="v" style="font-size:16px">${cats.length ? e$(catOf(cats[0][0]).category_name) + "<br>" + inr(cats[0][1]) : "—"}</div></div></div>
    <div class="sub" style="margin:6px 0">${monthName(p0)}: ${inr(pt)} · ${pctChange(mt, pt)}</div>
    <div class="xp-h">Daily trend</div>${colChart(mv, mlab)}
    <div class="xp-h">Category totals</div>${catBars(ml, mt)}
    ${bud.length ? `<div class="xp-h">Budget use</div>${bud.map(budgetHtml).join("")}` : ""}
    <div class="inline" style="margin-top:14px"><button class="btn" data-xpdf="month:${m0}">PDF for ${monthName(m0)}</button><button class="btn" data-xpdf="week:${w0}">PDF for this week</button></div>`;
}

/* ---------- Budgets (SRS 7) ---------- */
function budgetHtml(s){
  const name = s.b.category_id ? catOf(s.b.category_id).icon + " " + catOf(s.b.category_id).category_name : "Whole month";
  const cls = s.pct >= 1 ? "b" : s.pct >= .8 ? "w" : "";
  return `<div style="padding:8px 0;border-bottom:1px solid var(--line)"><div style="display:flex;justify-content:space-between;gap:8px"><b>${e$(name)}</b><span>${inr(s.spent)} / ${inr(s.b.amount_limit)}</span></div>
    <div class="xp-meter" role="img" aria-label="${Math.round(s.pct * 100)}% used"><i class="${cls}" style="width:${Math.min(100, s.pct * 100)}%"></i></div>
    <div class="sub">${s.left >= 0 ? inr(s.left) + " remaining" : inr(-s.left) + " over budget"} · ${Math.round(s.pct * 100)}% used</div></div>`;
}
function budgetsView(){
  const st = budgetStatus(startOfMonth(Date.now()));
  return `<div class="sub">Limits repeat every month. You get one alert at 80% and one when a budget is exceeded.</div>
    <div class="xp-h">${monthName(Date.now())}</div>${st.length ? st.map(s => budgetHtml(s) + `<div class="inline" style="margin:4px 0 6px"><button class="chipb" data-xbedit="${e$(s.b.budget_id)}">Change</button><button class="chipb" data-xbdel="${e$(s.b.budget_id)}">Remove</button></div>`).join("") : '<div class="xp-empty">No budgets yet.</div>'}
    <div class="xp-h">Set a budget</div>
    <div class="xp-filters"><select id="xbcat" aria-label="Budget for"><option value="">Whole month (all categories)</option>${activeCats().map(c => `<option value="${c.category_id}">${e$(c.category_name)}</option>`).join("")}</select>
      <input id="xbamt" inputmode="decimal" placeholder="Monthly limit, ₹" aria-label="Monthly limit in rupees"><button class="btn primary" data-xbsave>Save budget</button></div>
    <div class="xp-err" id="xberr"></div>`;
}

/* ---------- Save money ---------- */
function saveLine(m0){
  const s = savings(m0); if (!s.total) return "";
  return `<button class="xp-row" data-xtab="save"><span class="ic" aria-hidden="true">💡</span><b>You could save ${inr(s.total)}</b><span class="v">›</span><span class="s">Start with ${e$(catOf(s.rows[0].id).category_name)}</span></button>`;
}
function planHtml(m0, s){
  const left = PLAN.income - s.spent, [cls, msg] = goalCheck(m0, s);
  return `${PLAN.income ? `<div class="sub">${left >= 0 ? "Left over" : "Overspent"} <b style="color:${left >= 0 ? "var(--text)" : "var(--bad)"}">${inr(Math.abs(left))}</b> after spending ${inr(s.spent)}</div>` : ""}
    <div style="margin-top:6px;${cls ? `font-weight:700;color:var(--${cls})` : "color:var(--muted)"}">${msg}</div>`;
}
function saveRow(r){
  const c = catOf(r.id), d = r.spent - r.prev;
  return `<button class="xp-row" data-xsvcat="${e$(r.id)}"><span class="ic" aria-hidden="true">${c.icon}</span><b>${e$(c.category_name)}</b><span class="v" ${r.over ? 'style="color:var(--bad)"' : ""}>${inr(r.spent)}</span>
    <span class="s">${r.prev ? `Last month ${inr(r.prev)}${d ? ` · ${d > 0 ? "▲" : "▼"} ${inr(Math.abs(d))}` : ""}` : "Nothing last month"}</span>
    ${r.limit ? `<span class="s" style="display:block"><span class="xp-meter" style="display:block"><i class="${r.over ? "b" : r.spent >= r.limit * .8 ? "w" : ""}" style="width:${Math.min(100, r.spent / r.limit * 100)}%"></i></span>${r.over ? `<b style="font-size:inherit;color:var(--bad)">${inr(r.spent - r.limit)} over your ${inr(r.limit)} limit</b>` : `${inr(r.limit - r.spent)} left of your ${inr(r.limit)} limit`}</span>` : ""}
    ${r.save ? `<span class="s" style="display:block;color:var(--text)"><b style="font-size:inherit;color:var(--ok)">Save ${inr(r.save)}</b> · ${e$(tipFor(r.id)[1])}</span>` : ""}
    ${r.fixed ? `<span class="s">${inr(r.fixed)} of fixed costs left out of the cut</span>` : ""}</button>`;
}
function saveView(){
  const m0 = addMonths(startOfMonth(Date.now()), view.sv), s = savings(m0), top = s.rows[0], loan = LS.get("hunter.loan", {}), pay = toPaise(loan.pay || "");
  const f = v => v ? rupees(v).toLocaleString("en-IN") : "";
  return `<div class="xp-nav"><button class="chipb" data-xsv="-1" aria-label="Previous month">‹</button><b>${monthName(m0)}</b><button class="chipb" data-xsv="1" aria-label="Next month" ${view.sv >= 0 ? "disabled" : ""}>›</button></div>
    ${top && top.save ? `<div class="card"><h3>Start with ${e$(catOf(top.id).category_name)}</h3><div class="sub" style="margin-top:4px">Saves about <b style="color:var(--ok)">${inr(top.save)}</b>. ${e$(tipFor(top.id)[1])}</div></div>` : ""}
    <div class="card" style="margin-top:10px"><h3>Income and goal</h3>
      <div class="xp-filters" style="margin:10px 0 0"><label class="xp-dl">Monthly income, ₹<input id="xsvinc" inputmode="decimal" autocomplete="off" value="${f(PLAN.income)}"></label><label class="xp-dl">Savings goal, ₹<input id="xsvgoal" inputmode="decimal" autocomplete="off" value="${f(PLAN.goal)}"></label></div>
      ${!PLAN.income && pay > 0 ? `<button class="chipb" data-xsvpay="${pay}" style="margin-top:8px">Use ${inr(pay)} from Home loan</button>` : ""}
      <div id="xsvplan" aria-live="polite" style="margin-top:10px">${planHtml(m0, s)}</div></div>
    <div class="xp-h">Where you can save <small>tap to change</small></div>
    ${s.rows.length ? s.rows.map(saveRow).join("") : `<div class="xp-empty">No spends in ${monthName(m0)} yet. Add some and your suggestions appear here.</div>`}
    ${view.sv ? "" : '<button class="btn primary xp-add" data-xadd>＋ Add expense</button>'}
    <div class="sub" style="margin-top:12px">Income, goal and cuts stay only on this phone. They are not in HUNTER's backup file. The cuts are starting guesses, so change any that don't suit you.</div>
    <button class="chipb" data-xtab="more" style="margin-top:10px">Export spends for Excel</button>`;
}
function saveSheet(id){
  closeSheet();
  const c = catOf(id), b = budgetFor(id);
  sheetEl = document.createElement("div"); sheetEl.className = "xp-sheet"; sheetEl.setAttribute("role", "dialog"); sheetEl.setAttribute("aria-label", c.category_name);
  sheetEl.innerHTML = `<div><h3 style="margin:0">${c.icon} ${e$(c.category_name)}</h3>
    <label for="svl">Monthly limit, ₹ (leave empty for none)</label><input id="svl" inputmode="decimal" autocomplete="off" value="${b ? rupees(b.amount_limit) : ""}">
    <label for="svc">Cut to try, %</label><input id="svc" inputmode="numeric" autocomplete="off" value="${cutFor(id)}">
    <div class="sub" style="margin-top:8px">${e$(tipFor(id)[1])}</div>
    <div class="xp-err" id="sverr" role="alert"></div><div class="inline" style="margin-top:10px"><button class="btn primary" data-svsave>Save</button><button class="btn" data-svled>See spends</button><button class="btn" data-svclose>Cancel</button></div></div>`;
  document.body.appendChild(sheetEl);
  const el = sheetEl, q = s => el.querySelector(s);
  el.addEventListener("click", ev => { if (ev.target === el) closeSheet(); });
  q("[data-svclose]").onclick = closeSheet;
  q("[data-svled]").onclick = () => { closeSheet(); Object.assign(view, { tab: "ledger", q: "", tag: "", from: "", to: "", cat: id, lm: view.sv ? addMonths(startOfMonth(Date.now()), view.sv) : null }); TV.scrollTop = 0; render(); };
  q("[data-svsave]").onclick = async () => {
    const raw = q("#svl").value.trim(), lim = raw ? toPaise(raw) : 0, cutRaw = q("#svc").value.replace(/[%\s]/g, "") || "0", cut = Number(cutRaw);
    if (raw && !(lim > 0)) { q("#sverr").textContent = "Enter the limit in rupees, for example 5000, or leave it empty."; return; }
    if (!(cut >= 0 && cut <= 100)) { q("#sverr").textContent = "Enter a cut from 0 to 100."; return; }
    await setBudget(id, lim);
    if (cut === tipFor(id)[0]) delete PLAN.cuts[id]; else PLAN.cuts[id] = cut;
    savePlan(); closeSheet(); toast(c.category_name + " updated"); render();
  };
}
function bindSave(q, on){
  on("[data-xsv]", b => { view.sv = Math.min(0, view.sv + +b.dataset.xsv); render(); });
  on("[data-xsvcat]", b => saveSheet(b.dataset.xsvcat));
  on("[data-xsvpay]", b => { PLAN.income = +b.dataset.xsvpay; savePlan(); render(); });
  // update only the result while typing, so the keyboard stays open
  for (const [id, k] of [["#xsvinc", "income"], ["#xsvgoal", "goal"]]){ const el = q(id); if (el) el.oninput = () => {
    const v = el.value.trim() ? toPaise(el.value) : 0, box = q("#xsvplan");
    if (Number.isNaN(v)) { box.innerHTML = '<div style="color:var(--bad)">Enter amounts as numbers, for example 50000.</div>'; return; }
    PLAN[k] = v; savePlan(); const m0 = addMonths(startOfMonth(Date.now()), view.sv); box.innerHTML = planHtml(m0, savings(m0)); }; }
}

/* ---------- Recurring (SRS 6) ---------- */
function recurringView(){
  const det = detectRecurring(), rules = RULES.filter(r => !r.is_deleted && r.status !== "cancelled");
  let html = `<div class="sub">HUNTER looks at the last 3 months for payments that repeat every month. These are only suggestions: nothing repeats until you approve it.</div>`;
  html += `<div class="xp-h">Suggestions <small>${det.length}</small></div>` + (det.length ? det.map(d => `<div class="card" style="margin-bottom:8px"><b>${catOf(d.category_id).icon} ${e$(d.description)}</b> · ${inr(d.amount)} · ${e$(catOf(d.category_id).category_name)}
      <div class="sub">Seen: ${d.dates.map(fmtDate).join(", ")}</div><div class="sub">Confidence: <b>${d.confidence}</b> · ${e$(d.reason)}</div>
      <div class="inline" style="margin-top:8px"><button class="btn primary" data-xrok="${e$(d.key)}">Approve monthly on day ${d.due_day}</button><button class="btn" data-xrno="${e$(d.key)}">Not recurring</button></div></div>`).join("") : '<div class="xp-empty">No repeating payments found yet. Record a few months of expenses with the same description, or add a rule yourself below.</div>');
  html += `<div class="xp-h">Your monthly rules <small>${rules.length}</small></div>` + (rules.length ? rules.map(r => `<div class="card" style="margin-bottom:8px"><b>${catOf(r.category_id).icon} ${e$(r.description)}</b> · ${inr(r.amount)}
      <div class="sub">${r.status === "active" ? "Active" : "Paused"} · every month on day ${r.due_day}${r.status === "active" ? " · next " + fmtDate(nextDue(r)) : ""}${r.last_generated_period ? " · last added for " + monthName(dueAt(r.last_generated_period, 1)) : ""}</div>
      <div class="inline" style="margin-top:8px">${r.status === "active" ? `<button class="chipb" data-xrpause="${r.recurring_id}">Pause</button>` : `<button class="chipb" data-xrresume="${r.recurring_id}">Resume</button>`}
      <button class="chipb" data-xredit="${r.recurring_id}">Edit</button><button class="chipb" data-xrfix="${r.recurring_id}">Add a missed month</button><button class="chipb" data-xrcancel="${r.recurring_id}">Cancel rule</button></div></div>`).join("") : '<div class="xp-empty">No rules yet.</div>');
  html += `<button class="btn" data-xrnew style="margin-top:10px">＋ New monthly rule</button>`;
  return html;
}

/* ---------- Gmail/SMS suggestions ---------- */
function suggestView(){
  const sug = suggestions();
  return `<div class="sub">This month's debits from your Gmail and bank SMS. Add the ones that are expenses; card-bill payments, your own transfers and money you received are left out already.</div>
    ${sug.length > 1 ? `<div class="inline" style="margin:8px 0"><button class="chipb" data-xsall>Skip all ${sug.length}</button></div>` : ""}
    ${sug.length ? sug.map(s => `<div class="xp-row" style="cursor:default"><span class="ic" aria-hidden="true">${catOf(s.category_id).icon}</span><b>${e$(s.t.merchant)}</b><span class="v">₹${Math.round(s.t.amount).toLocaleString("en-IN")}</span>
      <span class="s">${fmtDay(s.t.date)} ${fmtTime(s.t.date)} · ${e$(s.t.src)} ${e$(s.t.bank || "")} · ${e$(catOf(s.category_id).category_name)}?
      <button class="chipb" data-xsadd="${e$(s.t.id)}">Add</button><button class="chipb" data-xsno="${e$(s.t.id)}">Not an expense</button></span></div>`).join("")
      : '<div class="xp-empty">Nothing new to review. Connect Gmail or allow SMS in Tools → Spends to get suggestions.</div>'}`;
}

/* ---------- Export, reminder, categories, sync (SRS 11, 13, 15) ---------- */
function syncLine(){
  if (!window.HunterSync) return "";
  const s = HunterSync.state();
  if (!s.configured) return SETTINGS.sync_prompt_dismissed ? "" : `<div class="xp-sync" style="margin-top:8px"><span class="dot"></span>Keep a synced copy in your Google Drive? <button class="chipb" data-xtab="more">Set up</button><button class="chipb" data-xsyncno>Not now</button></div>`;
  const pending = EXP.filter(e => e.sync_status !== "synced").length + RULES.filter(r => r.sync_status !== "synced").length + BUDGETS.filter(b => b.sync_status !== "synced").length;
  const cls = s.error ? "bad" : pending ? "warn" : "ok";
  return `<div class="xp-sync" style="margin-top:8px"><span class="dot ${cls}"></span>${s.error ? "Sync error: " + e$(s.error) : pending ? pending + " change" + (pending > 1 ? "s" : "") + " waiting to sync" : "Synced" + (s.last ? " · " + fmtTime(s.last) : "")}
    <button class="chipb" data-xsync>Sync now</button></div>`;
}
function moreView(){
  const lb = LS.get("hunter.lastBackup", 0);
  return `<div class="card"><b>Export</b><div class="sub">For Excel / Power BI (CSV) or to share (PDF). Uses the period and filters below.</div>
      <div class="xp-filters" style="margin-top:8px"><label class="xp-dl">From<input type="date" id="xefrom" value="${e$(view.from)}"></label><label class="xp-dl">To<input type="date" id="xeto" value="${e$(view.to)}"></label>
      <select id="xecat" aria-label="Category"><option value="">All categories</option>${CATS.map(c => `<option value="${c.category_id}">${e$(c.category_name)}</option>`).join("")}</select></div>
      <div class="inline"><button class="btn primary" data-xcsv>Export CSV</button><button class="btn" data-xpdf="range">Export PDF statement</button></div></div>
    <div class="card" style="margin-top:10px"><b>Daily reminder</b><div class="sub">One notification a day: "Have you recorded today's expenses?"</div>
      <div class="xp-filters" style="margin-top:8px;align-items:center"><label class="xp-chk"><input type="checkbox" id="xremon" ${SETTINGS.reminder_enabled ? "checked" : ""}> Remind me every day at</label>
      <input type="time" id="xremt" value="${e$(SETTINGS.reminder_time)}" aria-label="Reminder time"><button class="btn" data-xremsave>Save</button></div><div class="sub" id="xremres"></div></div>
    <div class="card" style="margin-top:10px"><b>Google Drive sync & backup</b><div id="xsyncbox">${window.HunterSync ? HunterSync.panel() : '<div class="sub">Loading…</div>'}</div>
      <div class="sub" style="margin-top:8px">Encrypted backup file (everything, including receipts): Settings → Backup. Last backup: <b>${lb ? fmtDate(lb) + " " + fmtTime(lb) : "never"}</b>.</div></div>
    <div class="card" style="margin-top:10px"><b>Settings</b>
      <div class="xp-filters" style="margin-top:8px;align-items:center"><label for="xwks" style="font-size:14px">Week starts on</label><select id="xwks">${[1, 0, 6].map(d => `<option value="${d}" ${weekStartDay() === d ? "selected" : ""}>${new Date(2024, 0, 7 + d).toLocaleDateString([], { weekday: "long" })}</option>`).join("")}</select></div>
      <label class="xp-chk"><input type="checkbox" id="xwhide" ${SETTINGS.widget_hide ? "checked" : ""}> Hide amounts on the home-screen widget</label>
      <div class="sub">Dates and totals use this phone's time zone (${e$(Intl.DateTimeFormat().resolvedOptions().timeZone || "local")}).</div></div>
    <div class="card" style="margin-top:10px"><b>Categories</b><div class="sub">Rename or hide any category. Past expenses keep their category even after a rename.</div>
      ${CATS.slice().sort((a, b) => a.sort_order - b.sort_order).map(c => `<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)">
        <span aria-hidden="true">${c.icon}</span><span style="flex:1;${c.is_active ? "" : "color:var(--muted);text-decoration:line-through"}">${e$(c.category_name)}</span>
        <button class="chipb" data-xcren="${e$(c.category_id)}">Rename</button>${c.category_id === "other" ? "" : `<button class="chipb" data-xchide="${e$(c.category_id)}">${c.is_active ? "Hide" : "Show"}</button>`}</div>`).join("")}
      <div class="xp-filters" style="margin-top:10px"><input id="xcnew" maxlength="30" placeholder="New category, e.g. Medical" aria-label="New category name"><button class="btn primary" data-xcadd>Add</button></div></div>`;
}

/* ---------- render ---------- */
function render(){
  if (!ready){ TV.innerHTML = shell('<div class="sub">Opening your expenses…</div>'); bindTools(); whenReady().then(render); return; }
  const body = { home: homeView, ledger: ledgerView, calendar: calendarView, reports: reportsView, budgets: budgetsView, save: saveView, recurring: recurringView, more: moreView, suggest: suggestView, dups: dupView }[view.tab] || homeView;
  const y = TV.scrollTop;
  TV.innerHTML = shell(body());
  if (window.HunterLook) HunterLook.dress();   // adds the picture header first, so the scroll position fits
  TV.scrollTop = y;
  bindTools(); bind();
}
function bind(){
  const q = s => TV.querySelector(s), on = (s, fn) => TV.querySelectorAll(s).forEach(b => b.onclick = ev => fn(b, ev));
  on("[data-xtab]", b => { view.tab = b.dataset.xtab; TV.scrollTop = 0; render(); });
  on("[data-xadd]", () => openSheet(null));
  on("[data-xadd-day]", b => { const d = new Date(+b.dataset.xaddDay), n = new Date(); d.setHours(n.getHours(), n.getMinutes()); openSheet(null, { transaction_datetime: d.getTime() }); });
  on("[data-xopen]", b => { const e = EXP.find(x => x.expense_id === b.dataset.xopen); if (e) openSheet(e); });
  on("[data-xmore]", () => { view.more = !view.more; render(); });
  on("[data-xcap]", b => { const c = q("#xpCap"); if (c) c.textContent = b.dataset.xcap; TV.querySelectorAll("[data-xcap]").forEach(x => x.style.opacity = x === b ? "1" : ".55"); });
  on("[data-xshow]", () => { view.show += 60; render(); });
  on("[data-xclear]", () => { Object.assign(view, { q: "", cat: "", tag: "", from: "", to: "" }); render(); });
  const qi = q("#xq"); if (qi){ let t; qi.oninput = () => { clearTimeout(t); t = setTimeout(() => { view.q = qi.value; render(); const n = q("#xq"); if (n){ n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); }; }
  for (const [id, k] of [["#xcat", "cat"], ["#xtag", "tag"], ["#xfrom", "from"], ["#xto", "to"]]){ const el = q(id); if (el) el.onchange = () => { view[k] = el.value; render(); }; }
  on("[data-xlm]", b => { const m = addMonths(view.lm || startOfMonth(Date.now()), +b.dataset.xlm); view.lm = m >= startOfMonth(Date.now()) ? null : m; view.show = 60; render(); });
  on("[data-xcal]", b => { view.calMonth = addMonths(view.calMonth || startOfMonth(Date.now()), +b.dataset.xcal); view.calDay = null; render(); });
  on("[data-xday]", b => { view.calDay = +b.dataset.xday; render(); });
  on("[data-xwk]", b => { view.wk = Math.min(0, view.wk + +b.dataset.xwk); render(); });
  on("[data-xmo]", b => { view.mo = Math.min(0, view.mo + +b.dataset.xmo); render(); });
  /* suggestions */
  on("[data-xsadd]", b => { const s = suggestions().find(x => x.t.id === b.dataset.xsadd); if (s) openSheet(null, { amount: Math.round(s.t.amount * 100), category_id: s.category_id, description: s.t.merchant, transaction_datetime: s.t.date, source: s.t.src === "SMS" ? "sms" : "gmail", source_ref: s.t.id }); });
  on("[data-xdupdel]", async b => { const e = EXP.find(x => x.expense_id === b.dataset.xdupdel); if (!e || !confirm("Delete this copy (" + inr(e.amount) + ", " + (e.description || "expense") + ")? The other copy stays.")) return; await deleteExpense(e); render(); toast("Duplicate deleted"); });
  on("[data-xdupok]", async b => { await setMeta("dupOk", Object.assign({}, META.dupOk, { [b.dataset.xdupok]: Date.now() })); render(); });
  on("[data-xsall]", async () => { if (!confirm("Skip all " + suggestions().length + " for now? They won't be suggested again.")) return; const d = Object.assign({}, META.suggestDismissed); suggestions().forEach(x => d[x.t.id] = Date.now()); await setMeta("suggestDismissed", d); render(); });
  on("[data-xsno]", async b => { await setMeta("suggestDismissed", Object.assign({}, META.suggestDismissed, { [b.dataset.xsno]: Date.now() })); render(); });
  /* budgets */
  on("[data-xbsave]", async () => {
    const amt = toPaise(q("#xbamt").value), cat = q("#xbcat").value || null, err = q("#xberr");
    if (!(amt > 0)) { err.textContent = "Enter a monthly limit in rupees, for example 5000."; return; }
    await setBudget(cat, amt); toast("Budget saved"); render();
  });
  on("[data-xbedit]", b => { const x = BUDGETS.find(y => y.budget_id === b.dataset.xbedit); if (!x) return; q("#xbcat").value = x.category_id || ""; q("#xbamt").value = rupees(x.amount_limit); q("#xbamt").focus(); });
  on("[data-xbdel]", async b => { const x = BUDGETS.find(y => y.budget_id === b.dataset.xbdel); if (!x || !confirm("Remove this budget?")) return;
    await setBudget(x.category_id, 0, x); render(); });
  bindSave(q, on);
  /* recurring */
  on("[data-xrok]", async b => { const d = detectRecurring().find(x => x.key === b.dataset.xrok); if (!d) return;
    const last = d.dates[d.dates.length - 1];
    await saveRule({ recurring_id: uid(), description: d.description, amount: d.amount, category_id: d.category_id, frequency: "monthly", due_day: d.due_day,
      start_date: addMonths(startOfMonth(last), 1), end_date: null, status: "active", confirmed_at: Date.now(), last_generated_period: periodOf(last), created_at: Date.now(), is_deleted: false });
    toast("Rule approved. It adds this expense every month."); render(); });
  on("[data-xrno]", async b => { await setMeta("recurringDismissed", Object.assign({}, META.recurringDismissed, { [b.dataset.xrno]: Date.now() })); render(); });
  const rule = id => RULES.find(r => r.recurring_id === id);
  on("[data-xrpause]", async b => { const r = rule(b.dataset.xrpause); r.status = "paused"; r.paused_at = Date.now(); await saveRule(r); render(); });
  on("[data-xrresume]", async b => { const r = rule(b.dataset.xrresume); r.status = "active";
    // paused months stay skipped; this month is added if its day has passed
    r.last_generated_period = prevPeriod(periodOf(Date.now())); await saveRule(r); await runRecurring(); render(); });
  on("[data-xrcancel]", async b => { if (!confirm("Cancel this rule? Expenses already added stay in your ledger.")) return; const r = rule(b.dataset.xrcancel); r.status = "cancelled"; r.end_date = Date.now(); await saveRule(r); render(); });
  on("[data-xrfix]", async b => { const r = rule(b.dataset.xrfix); const m = prompt("Which month was missed? (YYYY-MM)", prevPeriod(periodOf(Date.now())));
    if (!m) return; if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) { toast("Use the form YYYY-MM, e.g. 2026-11"); return; }
    const added = await generateOccurrence(r, m); toast(added ? "Added for " + m : "That month already has this expense (or it was deleted on purpose)."); render(); });
  on("[data-xredit]", b => ruleSheet(rule(b.dataset.xredit)));
  on("[data-xrnew]", () => ruleSheet(null));
  /* more */
  on("[data-xcsv]", () => exportCsv(exportList()));
  on("[data-xpdf]", b => { const v = b.dataset.xpdf; let a, z, title;
    if (v === "range"){ const l = exportList(); exportPdf(l.list, l.title); return; }
    const [k, t] = v.split(":"); a = +t;
    if (k === "month"){ z = addMonths(a, 1); title = "Monthly statement · " + monthName(a); } else { z = a + 7 * DAY; title = "Weekly statement · " + fmtDate(a) + " to " + fmtDate(z - DAY); }
    exportPdf(inRange(a, z).sort((x, y) => x.transaction_datetime - y.transaction_datetime), title, a, z); });
  on("[data-xremsave]", saveReminder);
  on("[data-xcadd]", async () => { const n = q("#xcnew").value.trim(); if (!n) { q("#xcnew").focus(); return; } await addCategory(n); toast("Category added: " + n); render(); });
  on("[data-xcren]", async b => { const c = CATS.find(x => x.category_id === b.dataset.xcren); if (!c) return;
    const n = (prompt("New name for " + c.category_name, c.category_name) || "").replace(/\s+/g, " ").trim().slice(0, 30); if (!n || n === c.category_name) return;
    if (CATS.some(x => x !== c && norm(x.category_name) === norm(n))) { toast("There's already a category called " + n); return; }
    await saveCats(CATS.map(x => x === c ? Object.assign({}, x, { category_name: n }) : x)); toast("Renamed to " + n); render(); });
  on("[data-xchide]", async b => { await saveCats(CATS.map(x => x.category_id === b.dataset.xchide ? Object.assign({}, x, { is_active: !x.is_active }) : x)); render(); });
  const wh = q("#xwhide"); if (wh) wh.onchange = async () => { SETTINGS.widget_hide = wh.checked; await setMeta("settings", SETTINGS); pushWidget(); toast(wh.checked ? "Widget amounts hidden" : "Widget shows amounts"); };
  const wk = q("#xwks"); if (wk) wk.onchange = async () => { SETTINGS.week_start_day = +wk.value; await setMeta("settings", SETTINGS); toast("Week start saved"); };
  on("[data-xsync]", () => window.HunterSync && HunterSync.now(true));
  on("[data-xsyncno]", async () => { SETTINGS.sync_prompt_dismissed = true; await setMeta("settings", SETTINGS); toast("OK. You can set up sync any time in Export & sync."); render(); });
  if (window.HunterSync && q("#xsyncbox")) HunterSync.bindPanel(q("#xsyncbox"));
}

/* ---------- add / edit sheet (SRS 2, 12) ---------- */
let sheetEl = null;
function closeSheet(){ if (sheetEl){ sheetEl.remove(); sheetEl = null; } }
async function openSheet(e, preset){
  closeSheet();
  const v = Object.assign({ amount: "", category_id: "", description: "", notes: "", tags: [], transaction_datetime: Date.now() }, e || {}, preset || {});
  const receipts = e ? (await Promise.all((e.receipt_ids || []).map(id => getOne("receipts", id)))).filter(r => r && !r.is_deleted && r.blob) : [];
  let newBlob = (preset && preset.receiptBlob) || null;
  sheetEl = document.createElement("div"); sheetEl.className = "xp-sheet"; sheetEl.setAttribute("role", "dialog"); sheetEl.setAttribute("aria-label", e ? "Edit expense" : "Add expense");
  sheetEl.innerHTML = `<div><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">${e ? "Edit expense" : "Add expense"}</h3><button class="chipb" data-xclose aria-label="Close">✕</button></div>
    <label for="xa">Amount (₹)</label><input id="xa" class="xp-amt" inputmode="decimal" autocomplete="off" placeholder="0" value="${v.amount ? rupees(v.amount) : ""}">
    <label>Category</label><div class="xp-chips" id="xc">${activeCats().concat(CATS.filter(c => !c.is_active && c.category_id === v.category_id)).map(c => `<button class="chipb ${v.category_id === c.category_id ? "on" : ""}" data-c="${c.category_id}">${c.icon} ${e$(c.category_name)}</button>`).join("")}</div>
    <div id="xoth" ${v.category_id === "other" ? "" : "hidden"}><label for="xcn">Type a category (optional)</label>
      <input id="xcn" maxlength="30" placeholder="e.g. Medical, Gift, Rent, Education"><div class="sub">It's saved as a new category you can pick next time.</div></div>
    <label for="xpay">Pay by</label><select id="xpay"><option value="">Not set</option>${Object.entries(PAY).map(([k, n]) => `<option value="${k}" ${v.pay_by === k ? "selected" : ""}>${n}</option>`).join("")}</select>
    <label for="xd">Description</label><input id="xd" maxlength="140" placeholder="e.g. Petrol" value="${e$(v.description)}">
    <label for="xt">Date & time</label><input id="xt" type="datetime-local" value="${localInput(v.transaction_datetime)}">
    <label for="xg">Tags (optional, comma separated)</label><input id="xg" placeholder="office lunch, weekend trip" value="${e$((v.tags || []).join(", "))}">
    <label for="xn">Notes (optional)</label><textarea id="xn" rows="2" maxlength="2000">${e$(v.notes)}</textarea>
    <label>Receipt (optional)</label><div class="inline" id="xr">${receipts.map(r => `<button class="chipb" data-xrcpt="${r.receipt_id}" aria-label="Open receipt"><img class="xp-thumb" alt="" src="${URL.createObjectURL(r.blob)}"></button>`).join("")}
      <button class="chipb" data-xcam>📷 Take photo</button><button class="chipb" data-xpick>🖼️ Choose photo</button></div>
    <div class="sub" id="xocr" aria-live="polite"></div>
    <div class="xp-err" id="xerr" role="alert"></div>
    <div class="inline" style="margin-top:10px"><button class="btn primary" data-xsave style="flex:1;min-height:48px">Save</button>${e ? '<button class="btn danger" data-xdel>Delete</button>' : ""}</div></div>`;
  document.body.appendChild(sheetEl);
  const el = sheetEl, q = s => el.querySelector(s);
  sheetEl.addEventListener("click", ev => { if (ev.target === el) closeSheet(); });
  q("[data-xclose]").onclick = closeSheet;
  el.querySelectorAll("[data-c]").forEach(b => b.onclick = () => { v.category_id = b.dataset.c; el.querySelectorAll("[data-c]").forEach(x => x.classList.toggle("on", x === b));
    q("#xoth").hidden = v.category_id !== "other"; if (v.category_id === "other") q("#xcn").focus(); });
  el.querySelectorAll("[data-xrcpt]").forEach(b => b.onclick = () => { const r = receipts.find(x => x.receipt_id === b.dataset.xrcpt); if (r) showReceipt(r.blob); });
  const scan = async blob => {
    const hint = q("#xocr"); if (typeof NATIVE === "undefined" || !NATIVE) return;
    hint.textContent = "Reading the receipt…";
    try {
      const r = await ocrBlob(blob);
      if (!r || (!r.amount && !r.merchant)) { hint.textContent = "Couldn't read an amount from this photo. Type it in."; return; }
      if (r.amount && !q("#xa").value) q("#xa").value = rupees(r.amount);
      if (r.merchant && !q("#xd").value) q("#xd").value = r.merchant;
      const lc = r.merchant && learned(r.merchant);
      if (lc && !v.category_id){ v.category_id = lc; el.querySelectorAll("[data-c]").forEach(x => x.classList.toggle("on", x.dataset.c === lc)); }
      hint.textContent = `Read from the photo: ${r.amount ? inr(r.amount) : "no amount"}${r.merchant ? " · " + r.merchant : ""}. Check before saving.`;
    } catch (err) { hint.textContent = "Couldn't read the photo: " + err.message; }
  };
  const takePhoto = async capture => {
    const f = await pickFile("image/*", capture); if (!f) return;
    try { newBlob = await compressImage(f); q("#xr").insertAdjacentHTML("afterbegin", `<img class="xp-thumb" alt="New receipt" src="${URL.createObjectURL(newBlob)}">`); scan(newBlob); }
    catch (err) { q("#xerr").textContent = err.message; }
  };
  if (newBlob){ q("#xr").insertAdjacentHTML("afterbegin", `<img class="xp-thumb" alt="Shared photo" src="${URL.createObjectURL(newBlob)}">`); if (!v.amount) scan(newBlob); }
  q("[data-xcam]").onclick = () => takePhoto("environment");
  q("[data-xpick]").onclick = () => takePhoto(null);
  setTimeout(() => { if (!e && el.isConnected) q("#xa").focus(); }, 60);
  q("[data-xsave]").onclick = async () => {
    const amount = toPaise(q("#xa").value), err = q("#xerr");
    if (!(amount > 0)) { err.textContent = "Enter an amount greater than zero, like 150 or 99.50."; q("#xa").focus(); return; }
    if (!v.category_id) { err.textContent = "Choose a category."; return; }
    if (v.category_id === "other" && q("#xcn").value.trim()) v.category_id = await addCategory(q("#xcn").value);
    const t = q("#xt").value ? new Date(q("#xt").value).getTime() : Date.now();
    try {
      const fields = { amount, category_id: v.category_id, description: q("#xd").value, notes: q("#xn").value, tags: q("#xg").value.split(","), transaction_datetime: t, pay_by: q("#xpay").value };
      if (preset && preset.source) Object.assign(fields, { source: preset.source, source_ref: preset.source_ref });
      if (preset && preset.notes && !e) fields.notes = fields.notes || preset.notes;
      let saved = await saveExpense(fields, e);
      if (newBlob){ const r = await addReceipt(saved.expense_id, newBlob); saved = await saveExpense(Object.assign({}, saved, { receipt_ids: [...(saved.receipt_ids || []), r.receipt_id] }), saved); }
      closeSheet(); toast(e ? "Expense updated" : "Saved " + inr(amount) + " · " + catOf(v.category_id).category_name); render();
    } catch (x) { err.textContent = x.message; }
  };
  if (e) q("[data-xdel]").onclick = async () => { if (!confirm("Delete this " + inr(e.amount) + " expense?")) return; await deleteExpense(e); closeSheet(); toast("Expense deleted"); render(); };
}
function showReceipt(blob){
  const d = document.createElement("div"); d.className = "xp-sheet"; d.style.alignItems = "center";
  d.innerHTML = `<div style="border-radius:16px;margin:12px;text-align:center"><img alt="Receipt" src="${URL.createObjectURL(blob)}" style="max-width:100%;max-height:78vh;border-radius:10px"><div class="inline" style="justify-content:center;margin-top:10px"><button class="btn" data-x>Close</button></div></div>`;
  d.onclick = ev => { if (ev.target === d || ev.target.dataset.x !== undefined) d.remove(); };
  document.body.appendChild(d);
}
function ruleSheet(r){
  closeSheet();
  const v = r || { description: "", amount: 0, category_id: "other", due_day: new Date().getDate() };
  sheetEl = document.createElement("div"); sheetEl.className = "xp-sheet"; sheetEl.setAttribute("role", "dialog");
  sheetEl.innerHTML = `<div><h3 style="margin:0">${r ? "Edit monthly rule" : "New monthly rule"}</h3>
    <label for="rd">Description</label><input id="rd" value="${e$(v.description)}" placeholder="e.g. Netflix">
    <label for="ra">Amount (₹)</label><input id="ra" inputmode="decimal" value="${v.amount ? rupees(v.amount) : ""}">
    <label for="rc">Category</label><select id="rc">${activeCats().map(c => `<option value="${c.category_id}" ${v.category_id === c.category_id ? "selected" : ""}>${e$(c.category_name)}</option>`).join("")}</select>
    <label for="rday">Day of month (1–31; short months use their last day)</label><input id="rday" type="number" min="1" max="31" value="${v.due_day}">
    <div class="xp-err" id="rerr"></div><div class="inline" style="margin-top:10px"><button class="btn primary" data-rsave>Save rule</button><button class="btn" data-rclose>Cancel</button></div></div>`;
  document.body.appendChild(sheetEl);
  const el = sheetEl, q = s => el.querySelector(s);
  q("[data-rclose]").onclick = closeSheet;
  q("[data-rsave]").onclick = async () => {
    const amt = toPaise(q("#ra").value), day = +q("#rday").value, d = q("#rd").value.trim();
    if (!d) { q("#rerr").textContent = "Add a description."; return; }
    if (!(amt > 0)) { q("#rerr").textContent = "Enter an amount greater than zero."; return; }
    if (!(day >= 1 && day <= 31)) { q("#rerr").textContent = "Day must be 1 to 31."; return; }
    const now = Date.now(), rule = r ? Object.assign({}, r) : { recurring_id: uid(), frequency: "monthly", status: "active", confirmed_at: now, created_at: now, is_deleted: false,
      start_date: startOfDay(now), end_date: null, last_generated_period: dueAt(periodOf(now), day) <= now ? periodOf(now) : prevPeriod(periodOf(now)) };
    Object.assign(rule, { description: d, amount: amt, category_id: q("#rc").value, due_day: day });
    rule.next_due_date = nextDue(rule);
    await saveRule(rule); closeSheet(); toast(r ? "Rule updated" : "Rule added: it starts from the next due date."); render();
  };
}

/* ---------- reminder ---------- */
async function saveReminder(){
  const on = TV.querySelector("#xremon").checked, t = TV.querySelector("#xremt").value || "21:00", res = TV.querySelector("#xremres");
  SETTINGS.reminder_enabled = on; SETTINGS.reminder_time = t; await setMeta("settings", SETTINGS);
  if (typeof NATIVE === "undefined" || !NATIVE){ res.textContent = "Daily reminders work in the HUNTER Android app."; return; }
  try {
    if (!on){ await hp("remindCancel", { rid: "expense-daily" }); res.textContent = "Daily reminder is off."; return; }
    const [h, m] = t.split(":").map(Number), d = new Date(); d.setHours(h, m, 0, 0); if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
    const r = await hp("remindDaily", { rid: "expense-daily", at: d.getTime(), title: "HUNTER expenses", text: "Have you recorded today's expenses? Update your expense ledger." });
    res.textContent = `✓ Every day at ${t}.` + (r === "approximate" ? " Android may deliver it a few minutes late on this phone (exact alarms are limited)." : "");
  } catch (x) { res.textContent = x.message === "permission_denied" ? "Allow notifications for HUNTER to get the reminder." : "Couldn't set it: " + x.message; }
}

/* ======================= export (SRS 13) ======================= */
function exportList(){
  const f = TV.querySelector("#xefrom"), t = TV.querySelector("#xeto"), c = TV.querySelector("#xecat");
  const from = f && f.value ? new Date(f.value + "T00:00").getTime() : 0, to = t && t.value ? new Date(t.value + "T00:00").getTime() + DAY : Infinity, cat = c ? c.value : "";
  const list = live().filter(e => e.transaction_datetime >= from && e.transaction_datetime < to && (!cat || e.category_id === cat)).sort((a, b) => a.transaction_datetime - b.transaction_datetime);
  const title = "Expense statement · " + (from ? fmtDate(from) : "all time") + (to < Infinity ? " to " + fmtDate(to - DAY) : "") + (cat ? " · " + catOf(cat).category_name : "");
  return Object.assign(list, { list, title });
}
function csvCell(v){ let s = String(v == null ? "" : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function exportCsv(list){
  if (!list.length) { toast("Nothing to export for that period."); return; }
  const head = ["expense_id", "date", "time", "amount_inr", "category", "description", "notes", "tags", "recurring", "source", "pay_by"];
  const rows = list.map(e => { const d = new Date(e.transaction_datetime);
    return [e.expense_id, ymd(d), pad(d.getHours()) + ":" + pad(d.getMinutes()), (e.amount / 100).toFixed(2), catOf(e.category_id).category_name, e.description, e.notes, (e.tags || []).join("; "), e.recurring_rule_id ? "yes" : "no", e.source || "manual", PAY[e.pay_by] || ""]; });
  const csv = "﻿" + [head, ...rows].map(r => r.map(csvCell).join(",")).join("\r\n");
  downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), "hunter-expenses-" + ymd(Date.now()) + ".csv");
  toast("CSV saved: " + list.length + " expenses");
}
/* Tiny PDF writer (text only, Helvetica, A4). No outside library, nothing leaves the phone. */
function exportPdf(list, title){
  if (!list.length) { toast("Nothing to export for that period."); return; }
  const A = s => String(s).normalize("NFKD").replace(/₹/g, "Rs ").replace(/[^\x20-\x7e]/g, "").replace(/[\\()]/g, "\\$&");
  const R = p => "Rs " + (p / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pages = []; let ops = [], y = 800;
  const text = (x, yy, s, size = 10, bold) => ops.push(`BT /${bold ? "F2" : "F1"} ${size} Tf ${x} ${yy} Td (${A(s)}) Tj ET`);
  const right = (x, yy, s, size = 10, bold) => text(x - A(s).length * size * 0.5, yy, s, size, bold);
  const line = yy => ops.push(`0.8 G 40 ${yy} m 555 ${yy} l S 0 G`);
  const newPage = () => { if (ops.length) pages.push(ops); ops = []; y = 800; };
  text(40, y, "HUNTER", 9, true); right(555, y, "Generated " + fmtDate(Date.now()) + " " + fmtTime(Date.now()), 9); y -= 26;
  text(40, y, title, 15, true); y -= 22;
  const total = sum(list); text(40, y, "Total spent: " + R(total) + "   (" + list.length + " expenses)", 11, true); y -= 22;
  text(40, y, "By category", 11, true); y -= 15;
  for (const [k, v] of byCat(list)){ text(50, y, catOf(k).category_name, 10); right(300, y, R(v), 10); right(360, y, Math.round(v / total * 100) + "%", 10); y -= 14; }
  y -= 10; text(40, y, "Transactions", 11, true); y -= 16;
  const header = () => { text(40, y, "Date", 9, true); text(130, y, "Category", 9, true); text(240, y, "Description", 9, true); right(555, y, "Amount", 9, true); y -= 6; line(y); y -= 12; };
  header();
  for (const e of list){
    if (y < 60){ newPage(); header(); }
    const d = new Date(e.transaction_datetime);
    text(40, y, ymd(d) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()), 9); text(130, y, catOf(e.category_id).category_name.slice(0, 20), 9);
    text(240, y, (e.description || "").slice(0, 48) + ((e.tags || []).length ? "  #" + e.tags.join(" #") : "").slice(0, 30), 9); right(555, y, R(e.amount), 9); y -= 14;
  }
  if (y < 70) newPage(); y -= 6; line(y); y -= 16; text(40, y, "Total", 10, true); right(555, y, R(total), 10, true);
  newPage();
  // assemble
  const objs = []; const add = s => { objs.push(s); return objs.length; };
  const f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"), f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const pagesId = objs.length + 1; objs.push(null);
  const kids = pages.map((p, i) => {
    const body = p.join("\n") + `\nBT /F1 8 Tf 520 30 Td (Page ${i + 1} of ${pages.length}) Tj ET`;
    const c = add(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
    return add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${c} 0 R >>`);
  });
  objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map(k => k + " 0 R").join(" ")}] /Count ${kids.length} >>`;
  const cat = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  let out = "%PDF-1.4\n", offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${objs.length + 1} /Root ${cat} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  downloadBlob(new Blob([out], { type: "application/pdf" }), "hunter-expenses-" + ymd(Date.now()) + ".pdf");
  toast("PDF saved: " + list.length + " expenses, " + inr(total));
}

/* ======================= backup hooks (SRS 11) ======================= */
const blobToB64 = b => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(",")[1] || ""); fr.readAsDataURL(b); });
const b64ToBlob = (s, type) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type }); };
async function dump(){
  await whenReady();
  const receipts = [];
  for (const r of await getAll("receipts")) receipts.push(Object.assign({}, r, { blob: undefined, data: r.blob ? await blobToB64(r.blob) : null }));
  return { v: 1, expenses: await getAll("expenses"), rules: await getAll("rules"), budgets: await getAll("budgets"), receipts,
    meta: (await getAll("meta")).filter(m => !/^sync/.test(m.k)) };
}
async function load(d){
  await whenReady();
  if (!d || d.v !== 1) throw new Error("Unknown expenses backup format");
  for (const e of d.expenses || []) { const cur = EXP.find(x => x.expense_id === e.expense_id); if (!cur || (e.updated_at || 0) >= (cur.updated_at || 0)) await put("expenses", Object.assign(e, { sync_status: "pending" })); }
  for (const r of d.rules || []) await put("rules", Object.assign(r, { sync_status: "pending" }));
  for (const b of d.budgets || []) await put("budgets", Object.assign(b, { sync_status: "pending" }));
  for (const r of d.receipts || []) { const x = Object.assign({}, r, { blob: r.data ? b64ToBlob(r.data, r.mime_type || "image/jpeg") : null, sync_status: "pending" }); delete x.data; await put("receipts", x); }
  for (const m of d.meta || []) await put("meta", m);
}

/* ======================= day summary (Home "Your day" card) ======================= */
function daySummary(){
  if (!ready) return null;
  const now = Date.now(), d0 = startOfDay(now), m0 = startOfMonth(now);
  const overall = budgetStatus(m0).find(s => !s.b.category_id);
  const bills = RULES.filter(r => !r.is_deleted && r.status === "active").map(r => ({ r, at: nextDue(r) }))
    .filter(x => x.at < d0 + 2 * DAY).sort((a, b) => a.at - b.at)
    .map(x => ({ description: x.r.description, amount: x.r.amount, at: x.at, today: x.at < d0 + DAY }));
  const week7 = []; for (let i = 6; i >= 0; i--){ const a = d0 - i * DAY; week7.push({ label: new Date(a).toLocaleDateString([], { weekday: "narrow" }), full: fmtDay(a), amount: sum(inRange(a, a + DAY)), today: i === 0 }); }
  const monthRecent = inRange(m0, addMonths(m0, 1)).sort((a, b) => b.transaction_datetime - a.transaction_datetime).slice(0, 5)
    .map(e => ({ id: e.expense_id, description: e.description || catOf(e.category_id).category_name, amount: e.amount, icon: catOf(e.category_id).icon, at: e.transaction_datetime }));
  const recent = live().sort((a, b) => b.transaction_datetime - a.transaction_datetime).slice(0, 3)
    .map(e => ({ id: e.expense_id, description: e.description || catOf(e.category_id).category_name, amount: e.amount, icon: catOf(e.category_id).icon, at: e.transaction_datetime }));
  return { today: sum(inRange(d0, d0 + DAY)), yesterday: sum(inRange(d0 - DAY, d0)), week: sum(inRange(startOfWeek(now), startOfWeek(now) + 7 * DAY)), month: sum(inRange(m0, addMonths(m0, 1))),
    loggedToday: inRange(d0, d0 + DAY).length, any: live().length > 0, week7, recent, monthRecent, monthCount: inRange(m0, addMonths(m0, 1)).length, recurringToReview: detectRecurring().length, suggestionsToReview: suggestions().length, dupsToReview: dupPairs().length,
    budget: overall ? { left: overall.left, limit: overall.b.amount_limit, pct: overall.pct } : null, bills, inr, inrShort, fmtDay, fmtTime };
}

/* ======================= wiring ======================= */
window.HunterExpenses = {
  add: () => { HunterExpenses.open("home"); openSheet(null); },
  scan: () => { HunterExpenses.open("home"); openSheet(null).then(() => { const b = sheetEl && sheetEl.querySelector("[data-xcam]"); if (b) b.click(); }); },
  openExpense: id => { const e = EXP.find(x => x.expense_id === id); HunterExpenses.open("ledger"); if (e) openSheet(e); },
  dump, load, whenReady, daySummary, open: tab => { document.querySelector('nav button[data-v="toolsView"]').click(); view.tab = tab || "home"; openPanel("expenses"); },
  _internal: { get EXP(){ return EXP; }, get RULES(){ return RULES; }, get BUDGETS(){ return BUDGETS; }, get META(){ return META; },
    put, getAll, getOne, setMeta, runRecurring, parseExpense, learned, readReceipt, addCategory, saveCats, get CATS(){ return CATS; }, saveExpense, deleteExpense, detectRecurring, totalsNow, budgetStatus, inRange, sum, catOf,
    reload: async () => { EXP = await getAll("expenses"); RULES = await getAll("rules"); BUDGETS = await getAll("budgets");
      const c = await getOne("meta", "categories"); if (c && c.v){ META.categories = c.v; CATS = c.v; } }, render: () => currentPanel === "expenses" && render() }
};
const _rt = renderTools;
renderTools = function(){
  if (currentPanel === "expenses") return render();
  _rt();
  if (currentPanel === "home"){
    const g = document.querySelector("#toolsView .tgrid");
    if (g && !g.querySelector('[data-go="expenses"]')){
      const sub = ready ? (live().length ? inr(totalsNow().month) + " this month" : "Track daily spending") : "Daily spending ledger";
      g.insertAdjacentHTML("afterbegin", `<button class="tile" data-go="expenses"><i>💰</i><b>Expenses</b><span>${sub}</span></button>`);
      g.querySelector('[data-go="expenses"]').onclick = () => { view.tab = "home"; openPanel("expenses"); };
    }
  }
};
/* share sheet & home-screen widget (data from other apps only pre-fills a form you confirm) */
let takingAction = false;
async function takeActions(){
  if (typeof NATIVE === "undefined" || !NATIVE || takingAction) return;
  takingAction = true;
  try {
    await whenReady();
    const a = await hp("takeAction"); if (!a || !a.type) return;
    if (a.type === "openExpenses") return HunterExpenses.open("home");
    if (a.type === "addExpense"){ HunterExpenses.open("home"); return openSheet(null); }
    if (a.type === "share" && a.kind === "image"){
      HunterExpenses.open("home");
      const bin = atob(a.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const blob = await compressImage(new File([u], "shared", { type: /^image\/(jpeg|png|webp)$/.test(a.mime) ? a.mime : "image/jpeg" }));
      return openSheet(null, { receiptBlob: blob });
    }
    if (a.type === "share" && a.kind === "text"){
      const r = readReceipt(a.text);
      if (r.amount){ HunterExpenses.open("home"); return openSheet(null, { amount: r.amount, description: r.merchant, category_id: (r.merchant && learned(r.merchant)) || "", notes: String(a.text).slice(0, 500) }); }
      document.querySelector('nav button[data-v="chatView"]').click();
      const box = document.getElementById("input"); if (box){ box.value = String(a.text).slice(0, 2000); box.focus(); }
      toast("No amount found, so I put the text in chat.");
    }
  } catch (e) { toast("Couldn't open that: " + e.message); }
  finally { takingAction = false; }
}
if (typeof hpListeners !== "undefined") hpListeners.action = [() => takeActions()];
whenReady().then(takeActions);

const prevIntercept = window.hunterIntercept;
window.hunterIntercept = async (text, voice) => (await expenseFromChat(text, voice)) || (prevIntercept ? prevIntercept(text, voice) : false);
window.addEventListener("focus", () => { if (ready) runRecurring(); });
boot();
})();
