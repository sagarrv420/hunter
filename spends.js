/* HUNTER Spends: reads bank / card / UPI alert SMS on the phone and shows where money went.
   Runs entirely on the device. Nothing is uploaded or sent to any AI. */
"use strict";
(function(){
const box = document.createElement("div"); box.id = "spendsBox";
document.getElementById("dashView").prepend(box);

document.head.insertAdjacentHTML("beforeend", `<style>
#spendsBox{margin-bottom:12px}
.sp-head{display:flex;align-items:center;gap:8px;margin-bottom:10px}
.sp-head h3{margin:0;flex:1}
.sp-total{font:700 34px var(--head,system-ui);letter-spacing:-.02em;margin:2px 0}
.sp-row{display:flex;align-items:center;gap:10px;padding:7px 0;width:100%;background:none;border:0;color:var(--text);text-align:left;font:inherit}
.sp-row .lbl{width:96px;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sp-row .trk{flex:1;height:10px;border-radius:5px;background:var(--panel2);overflow:hidden}
.sp-row .trk i{display:block;height:100%;border-radius:0 5px 5px 0;background:var(--brand)}
.sp-row .amt{width:84px;text-align:right;font-size:13.5px;font-variant-numeric:tabular-nums}
.sp-row.on .lbl{font-weight:700}
.sp-days{display:flex;align-items:flex-end;gap:2px;height:96px;border-bottom:1px solid var(--line);margin-top:6px}
.sp-days button{flex:1;border:0;padding:0;background:none;height:100%;display:flex;align-items:flex-end}
.sp-days button i{display:block;width:100%;background:var(--brand);border-radius:4px 4px 0 0;min-height:2px;opacity:.85}
.sp-days button.sel i{opacity:1;background:var(--sage)}
.sp-axis{display:flex;justify-content:space-between;font-size:11.5px;color:var(--muted);margin-top:4px}
.sp-cap{font-size:13px;color:var(--muted);min-height:18px;margin-top:4px}
.sp-tx{display:flex;gap:10px;align-items:center;padding:9px 0;border-top:1px solid var(--line)}
.sp-tx:first-child{border-top:0}
.sp-tx .m{flex:1;min-width:0}.sp-tx .m b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14.5px}
.sp-tx .v{font-variant-numeric:tabular-nums;font-weight:700}
.sp-tx .v.cr{color:var(--ok)}
.sp-cat{font-size:11.5px;background:var(--soft);padding:2px 8px;border-radius:9px;white-space:nowrap}
</style>`);

const inr = n => "₹" + Math.round(n).toLocaleString("en-IN");
const CATS = [
  ["Food", /swiggy|zomato|domino|pizza|kfc|mcdonald|burger|restaurant|cafe|eatsure|starbucks|bakery|hotel/],
  ["Groceries", /bigbasket|blinkit|zepto|dmart|grofers|jiomart|more retail|reliance fresh|supermarket|kirana|instamart/],
  ["Shopping", /amazon|flipkart|myntra|ajio|meesho|nykaa|tata ?cliq|croma|reliance digital|decathlon|ikea/],
  ["Travel", /uber|ola|rapido|irctc|redbus|makemytrip|goibibo|indigo|air ?india|vistara|akasa|metro|fastag|toll|cleartrip|yatra/],
  ["Fuel", /petrol|fuel|hpcl|bpcl|iocl|indian oil|bharat petroleum|shell|nayara/],
  ["Bills", /airtel|\bjio\b|vodafone|\bvi\b|bsnl|electricity|bescom|tneb|mseb|water|gas|broadband|act fibernet|recharge|dth|tata ?play|bill ?desk|billpay/],
  ["Entertainment", /netflix|hotstar|prime video|spotify|bookmyshow|pvr|inox|youtube|zee5|sonyliv|jiocinema|steam|playstation/],
  ["Health", /pharm|apollo|medplus|1mg|netmeds|hospital|clinic|diagnostic|practo/],
  ["EMI & loans", /\bemi\b|loan|bajaj fin|home credit|insurance|\blic\b|premium|sip|mutual fund|zerodha|groww/],
  ["Cash", /atm|cash withdrawal|withdrawn at/]
];
const BANKS = { HDFCBK: "HDFC", HDFCBN: "HDFC", ICICIB: "ICICI", ICICIT: "ICICI", SBIINB: "SBI", SBIUPI: "SBI", SBICRD: "SBI Card", ATMSBI: "SBI", AXISBK: "Axis", KOTAKB: "Kotak", PAYTMB: "Paytm", IDFCFB: "IDFC First", YESBNK: "Yes Bank", PNBSMS: "PNB", BOBTXN: "Bank of Baroda", CANBNK: "Canara", UNIONB: "Union Bank", INDBNK: "Indian Bank", AUBANK: "AU Bank", FEDBNK: "Federal", AMEXIN: "Amex", JUPITR: "Jupiter", FIMONY: "Fi", SLICEIT: "slice", ONECRD: "OneCard", GPAY: "GPay", PHONPE: "PhonePe" };
const bankOf = from => { const code = String(from || "").toUpperCase().replace(/^[A-Z]{2}-/, "").replace(/-[A-Z]$/, ""); return BANKS[code] || code; };
const isBusinessSender = from => /[A-Za-z]/.test(from || "") && !/^\+?\d[\d\s-]{6,}$/.test(from || "");

function parse(s){
  const body = s.body || "", l = body.toLowerCase();
  if (!isBusinessSender(s.from)) return null;
  if (/\b(otp|one time password|verification code)\b/.test(l)) return null;
  if (/\b(is due|due on|due date|payment due|requested|request(ed)? money|collect request|declined|failed|unsuccessful|will be debited|to be debited|offer|cashback up ?to|pre-?approved|apply now|win )\b/.test(l)) return null;
  const am = body.match(/(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i) || body.match(/\b(?:debited|credited|paid|spent|sent)\s+(?:by|for|with|of)?\s*([\d,]+(?:\.\d{1,2})?)\b/i); if (!am) return null;
  const amount = parseFloat(am[1].replace(/,/g, "")); if (!(amount > 0) || amount > 1e8) return null;
  const deb = l.search(/\b(debited|spent|paid|sent|withdrawn|purchase|txn of|used for|charged|deducted|transferred to|payment of)\b/);
  const cre = l.search(/\b(credited|received|deposited|refund(ed)?)\b/);
  let type = null;
  if (deb >= 0 && (cre < 0 || deb < cre)) type = "debit"; else if (cre >= 0) type = "credit"; else return null;
  let merchant = "";
  const vpa = body.match(/(?:to|from|vpa)\s+([a-z0-9._-]{3,}@[a-z]{2,})/i);
  const stop = /^(rs|inr|a\/?c|ac|acct|account|your|card|bank|you|date|the|upi|neft|imps)\b/i;
  let mm = null;
  for (const m of body.matchAll(/\b(?:at|to|towards|for|by|from|info:?)\s+([A-Za-z][A-Za-z0-9&'._\- ]{2,38}?)(?=\s+(?:on|ref|refno|upi|via|avl|avbl|if|thru|using|from|txn|dated|not)\b|[.,;(]|\s*$)/gi)){
    const c = m[1].trim().replace(/^(neft|imps|rtgs|upi)\s+/i, "");
    if (c.length >= 3 && !stop.test(c) && !/^\d/.test(c)){ mm = [m[0], c]; break; }
  }
  if (vpa) merchant = vpa[1].split("@")[0].replace(/[._-]+/g, " ");
  if (mm) merchant = mm[1];
  merchant = merchant.replace(/\b(a\/c|ac|xx+\d*)\b.*$/i, "").replace(/\s+/g, " ").trim();
  if (!merchant || /^\d+$/.test(merchant)) merchant = type === "credit" ? "Money received" : "Other";
  merchant = merchant.split(" ").slice(0, 4).map(w => (w.length <= 3 && !/[aeiou]/i.test(w)) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()).join(" ");
  const acct = (body.match(/(?:a\/c|ac|acct|account|card)[^\d]{0,14}(\d{3,4})\b/i) || [])[1] || "";
  const hay = (merchant + " " + l);
  let cat = type === "credit" ? "Income" : "Other";
  if (type === "debit"){ for (const [n, re] of CATS) if (re.test(hay)){ cat = n; break; } if (cat === "Other" && (vpa || /\bupi\b/.test(l))) cat = "UPI transfers"; }
  return { amount, type, merchant, cat, bank: bankOf(s.from), acct, date: s.date, body };
}
function dedupe(list){
  const out = [];
  for (const t of list.sort((a, b) => b.date - a.date)){
    if (out.some(o => o.type === t.type && o.amount === t.amount && Math.abs(o.date - t.date) < 3 * 60000)) continue;
    out.push(t);
  }
  return out;
}

let txns = null, loadedAt = 0, period = "month", catFilter = null, selDay = null, loading = false;
function range(p){
  const now = new Date(), s0 = new Date(now.getFullYear(), now.getMonth(), 1);
  if (p === "7d"){ const a = new Date(); a.setHours(0, 0, 0, 0); a.setDate(a.getDate() - 6); return [a.getTime(), Date.now() + 1]; }
  if (p === "last"){ const a = new Date(now.getFullYear(), now.getMonth() - 1, 1); return [a.getTime(), s0.getTime()]; }
  return [s0.getTime(), Date.now() + 1];
}
async function load(force){
  if (loading || (!force && txns && Date.now() - loadedAt < 120000)) return;
  loading = true; paint();
  try{
    const since = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1).getTime();
    const sms = await hp("sms", { limit: 3000, since });
    txns = dedupe(sms.map(parse).filter(Boolean)); loadedAt = Date.now();
  }catch(e){ txns = { error: e.message }; }
  loading = false; paint();
}
function paint(){
  const native = typeof NATIVE !== "undefined" && NATIVE;
  if (!native){
    box.innerHTML = `<div class="card"><h3>Spends</h3><div class="sub">See where your money goes, read from your bank and UPI SMS on your phone. This works in the HUNTER Android app.</div>
      <div class="inline"><a class="btn primary" style="text-decoration:none" href="https://github.com/sagarrv420/hunter/releases/download/android-latest/hunter.apk">Get the Android app</a></div></div>`;
    return;
  }
  if (!txns){ box.innerHTML = `<div class="card"><h3>Spends</h3><div class="sub">${loading ? "Reading your bank SMS…" : ""}</div></div>`; return; }
  if (txns.error){
    box.innerHTML = `<div class="card"><h3>Spends</h3><div class="sub">${txns.error === "permission_denied" ? "HUNTER needs permission to read SMS to find your bank alerts." : "Couldn't read SMS: " + esc(txns.error)}</div>
      <div class="inline"><button class="btn primary" id="spAllow">Allow SMS access</button></div></div>`;
    document.getElementById("spAllow").onclick = async () => { try { await hp("perm", { groups: ["sms"] }); } catch {} txns = null; load(true); };
    return;
  }
  const [a, b] = range(period);
  const inP = txns.filter(t => t.date >= a && t.date < b);
  const debits = inP.filter(t => t.type === "debit"), credits = inP.filter(t => t.type === "credit");
  const spent = debits.reduce((s, t) => s + t.amount, 0), got = credits.reduce((s, t) => s + t.amount, 0);
  // categories
  const byCat = {}; debits.forEach(t => byCat[t.cat] = (byCat[t.cat] || 0) + t.amount);
  const cats = Object.entries(byCat).sort((x, y) => y[1] - x[1]); const cmax = cats.length ? cats[0][1] : 1;
  // days
  const days = []; for (let d = new Date(a); d.getTime() < Math.min(b, Date.now() + 1); d.setDate(d.getDate() + 1)) days.push(new Date(d));
  const dayKey = t => new Date(t).toDateString();
  const byDay = {}; debits.forEach(t => { const k = dayKey(t.date); byDay[k] = (byDay[k] || 0) + t.amount; });
  const dmax = Math.max(1, ...days.map(d => byDay[d.toDateString()] || 0));
  // merchants
  const byM = {}; debits.forEach(t => byM[t.merchant] = (byM[t.merchant] || 0) + t.amount);
  const merch = Object.entries(byM).sort((x, y) => y[1] - x[1]).slice(0, 5);
  let list = inP; if (catFilter) list = list.filter(t => t.cat === catFilter); if (selDay) list = list.filter(t => dayKey(t.date) === selDay);
  const label = { month: "This month", last: "Last month", "7d": "Last 7 days" };
  const fmtD = d => d.toLocaleDateString([], { day: "numeric", month: "short" });

  box.innerHTML = `<div class="card">
    <div class="sp-head"><h3>Spends</h3><button class="btn" id="spRefresh" aria-label="Refresh">${loading ? "…" : "Refresh"}</button></div>
    <div class="seg" id="spSeg">${Object.entries(label).map(([k, v]) => `<button data-p="${k}" class="${period === k ? "on" : ""}">${v}</button>`).join("")}</div>
    <div style="margin-top:14px"><div class="sub">Spent · ${label[period].toLowerCase()}</div>
      <div class="sp-total">${inr(spent)}</div>
      <div class="sub">${debits.length} payment${debits.length === 1 ? "" : "s"}${got ? " · " + inr(got) + " received" : ""}</div></div>
    ${days.length > 1 ? `<div class="sp-days" id="spDays">${days.map(d => { const v = byDay[d.toDateString()] || 0;
        return `<button data-d="${d.toDateString()}" class="${selDay === d.toDateString() ? "sel" : ""}" aria-label="${fmtD(d)}: ${inr(v)}"><i style="height:${Math.max(2, v / dmax * 100)}%"></i></button>`; }).join("")}</div>
      <div class="sp-axis"><span>${fmtD(days[0])}</span><span>${fmtD(days[days.length - 1])}</span></div>
      <div class="sp-cap" id="spCap">${selDay ? fmtD(new Date(selDay)) + " · " + inr(byDay[selDay] || 0) + " · tap again to clear" : "Tap a day to see its payments"}</div>` : ""}
  </div>
  ${cats.length ? `<div class="card" style="margin-top:10px"><h3>By category</h3>
    ${cats.map(([c, v]) => `<button class="sp-row ${catFilter === c ? "on" : ""}" data-c="${esc(c)}"><span class="lbl">${esc(c)}</span><span class="trk"><i style="width:${Math.max(3, v / cmax * 100)}%"></i></span><span class="amt">${inr(v)}</span></button>`).join("")}
    <div class="hint">Tap a category to filter the list below.</div></div>` : ""}
  ${merch.length ? `<div class="card" style="margin-top:10px"><h3>Top places</h3>${merch.map(([m, v], i) => `<div class="sp-tx"><span class="m"><b>${esc(m)}</b></span><span class="v">${inr(v)}</span></div>`).join("")}</div>` : ""}
  <div class="card" style="margin-top:10px"><h3>${catFilter || selDay ? "Filtered payments" : "Recent"}${catFilter || selDay ? ` <button class="btn" id="spClear" style="padding:3px 10px;font-size:12px;margin-left:6px">Clear</button>` : ""}</h3>
    ${list.length ? list.slice(0, 25).map(t => `<div class="sp-tx"><span class="m"><b>${esc(t.merchant)}</b><span class="sub">${esc(t.bank)}${t.acct ? " ··" + esc(t.acct) : ""} · ${new Date(t.date).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span></span><span class="sp-cat">${esc(t.cat)}</span><span class="v ${t.type === "credit" ? "cr" : ""}">${t.type === "credit" ? "+" : ""}${inr(t.amount)}</span></div>`).join("")
      : '<div class="sub">No bank or UPI alerts found for this period.</div>'}
    <div class="hint">🔒 Read from SMS on this phone only. Nothing is uploaded or sent to any AI.</div></div>`;

  box.querySelector("#spRefresh").onclick = () => load(true);
  box.querySelectorAll("#spSeg button").forEach(x => x.onclick = () => { period = x.dataset.p; catFilter = null; selDay = null; paint(); });
  box.querySelectorAll("[data-c]").forEach(x => x.onclick = () => { catFilter = catFilter === x.dataset.c ? null : x.dataset.c; paint(); });
  box.querySelectorAll("[data-d]").forEach(x => x.onclick = () => { selDay = selDay === x.dataset.d ? null : x.dataset.d; paint(); });
  const cl = box.querySelector("#spClear"); if (cl) cl.onclick = () => { catFilter = null; selDay = null; paint(); };
}
window.__spendsParse = parse;
const _refresh = refreshDash;
refreshDash = function(){ _refresh(); paint(); load(false); };
paint();
})();
