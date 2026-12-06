/* HUNTER Ledger: money in / money out from Gmail (via your own Google Apps Script link) and bank SMS (Android app).
   Everything is parsed and stored on this device only. Nothing is sent to any AI. */
"use strict";
(function(){
/* ======================= helpers ======================= */
const DAY = 86400000, MONTHS = 6;
const inr = n => (n < 0 ? "−" : "") + "₹" + Math.abs(Math.round(n)).toLocaleString("en-IN");
const title = s => String(s || "").toLowerCase().replace(/\b([a-z])/g, c => c.toUpperCase()).replace(/\b(Upi|Neft|Imps|Atm|Emi|Hp|Sbi|Icici|Hdfc|Ltd|Llp)\b/g, w => w.toUpperCase());
const amountOf = t => { const m = t.match(/(?:inr|rs\.?|₹)\s*([\d,]*\.?\d+)/i); if (!m) return 0; const v = parseFloat(m[1].replace(/,/g, "")); return v > 0 && v < 1e8 ? v : 0; };
const acctOf = t => (t.match(/(?:x{2,}|\*{2,})[\sx*-]*(\d{4})\b/i) || t.match(/(?:card|card no\.?|a\/c|acct|account|ending)\s*(?:no\.?\s*)?(?:[x*]+\s*)?(\d{4})\b/i) || [])[1] || "";
const MAIL_BANKS = [[/icici/, "ICICI"], [/axis/, "Axis"], [/sc\.com|stanchart|standard chartered/, "StanChart"], [/kotak/, "Kotak"], [/indusind/, "IndusInd"], [/hdfc/, "HDFC"], [/sbi/, "SBI"], [/yesbank/, "Yes Bank"], [/idfc/, "IDFC First"], [/federal/, "Federal"], [/aubank/, "AU Bank"],
  [/razorpay/, "Razorpay"], [/amazonpay|amazon/, "Amazon Pay"], [/pluxee|sodexo/, "Pluxee"], [/paytm/, "Paytm"], [/phonepe/, "PhonePe"], [/jio/, "Jio"], [/cred\.club/, "CRED"]];
const bankOfMail = f => { const l = String(f || "").toLowerCase(); for (const [re, n] of MAIL_BANKS) if (re.test(l)) return n; return (l.match(/@([a-z0-9-]+)\./) || [])[1] || "Email"; };
const PLATFORMS = [[/amazon/, "Amazon"], [/flipkart/, "Flipkart"], [/swiggy|instamart/, "Swiggy"], [/zomato|blinkit/, "Zomato / Blinkit"], [/\bjio\b|jiohome|jiofiber|reliance jio/, "Jio"], [/airtel/, "Airtel"], [/\bcred\b/, "CRED"],
  [/1mg/, "Tata 1mg"], [/myntra/, "Myntra"], [/\buber\b/, "Uber"], [/\bola\b/, "Ola"], [/rapido/, "Rapido"], [/irctc/, "IRCTC"], [/bigbasket/, "BigBasket"], [/zepto/, "Zepto"], [/netflix/, "Netflix"], [/spotify/, "Spotify"],
  [/youtube/, "YouTube"], [/google/, "Google"], [/apple/, "Apple"], [/makemytrip|mmt/, "MakeMyTrip"], [/bookmyshow/, "BookMyShow"], [/nykaa/, "Nykaa"], [/ajio/, "AJIO"], [/meesho/, "Meesho"], [/dmart|avenue supermart/, "DMart"],
  [/paytm/, "Paytm"], [/phonepe/, "PhonePe"], [/pluxee|sodexo/, "Pluxee"], [/apollo/, "Apollo"], [/decathlon/, "Decathlon"], [/croma/, "Croma"], [/reliance digital/, "Reliance Digital"], [/starbucks/, "Starbucks"]];
const platformOf = raw => {
  const l = String(raw || "").toLowerCase();
  for (const [re, n] of PLATFORMS) if (re.test(l)) return n;
  const c = String(raw || "").replace(/\b(private|pvt|limited|ltd|llp|india|e ?commerce|technologies|solutions|services|payments?)\b\.?/gi, " ").replace(/[^A-Za-z0-9&' ]/g, " ").replace(/\s+/g, " ").trim();
  return c ? title(c.split(" ").slice(0, 3).join(" ")) : "Other";
};
const CATS = [
  ["Food", /swiggy|zomato|domino|pizza|kfc|mcdonald|burger|restaurant|cafe|eatsure|starbucks|bakery|food/],
  ["Groceries", /bigbasket|blinkit|zepto|dmart|jiomart|instamart|supermarket|grocer/],
  ["Shopping", /amazon|flipkart|myntra|ajio|meesho|nykaa|tata ?cliq|croma|reliance digital|decathlon|ikea/],
  ["Travel", /uber|\bola\b|rapido|irctc|redbus|makemytrip|goibibo|indigo|air ?india|akasa|metro|fastag|toll|cleartrip/],
  ["Fuel", /petrol|fuel|hpcl|bpcl|iocl|indian oil|nayara/],
  ["Bills & recharge", /airtel|\bjio\b|vodafone|\bvi\b|bsnl|electricity|bescom|water|broadband|fiber|recharge|dth|bill ?pay|billdesk/],
  ["Entertainment", /netflix|hotstar|prime video|spotify|bookmyshow|pvr|inox|youtube|zee5|sonyliv|steam/],
  ["Health", /pharm|apollo|medplus|1mg|netmeds|hospital|clinic|diagnostic|practo/],
  ["EMI & investments", /\bemi\b|loan|insurance|\blic\b|premium|\bsip\b|mutual fund|zerodha|groww/],
  ["Rent & CRED", /\bcred\b|\brent\b/],
  ["Cash", /\batm\b|cash withdrawal/]
];
const catOf = (type, hay) => {
  hay = String(hay).toLowerCase();
  if (type === "transfer") return "Card bills";
  if (type === "credit") return /refund/.test(hay) ? "Refunds" : /pluxee|meal/.test(hay) ? "Meal card" : /salary/.test(hay) ? "Salary" : "Money received";
  for (const [n, re] of CATS) if (re.test(hay)) return n;
  return /\bupi\b|vpa|@/.test(hay) ? "UPI transfers" : /neft|imps|rtgs|destination account|transfer/.test(hay) ? "Bank transfers" : "Other";
};

/* ======================= Gmail parser ======================= */
function parseMail(m){
  const T = String((m.subject || "") + " | " + (m.text || "")).replace(/\s+/g, " ");
  const L = T.toLowerCase(), S = String(m.subject || "").toLowerCase();
  if (/statement|e-?statement|emis? starting|diamonds|upcoming payment|will be (debited|charged)|\botp\b|one time password|pledge|kyc|reward points|offer|newsletter|password|login alert|return of /.test(S)) return null;
  const amount = amountOf(/spent|transaction of|for inr|refund of/.test(L) ? T.slice(Math.max(0, L.search(/spent|transaction of|for inr|refund of|paid successfully/) - 20)) : T) || amountOf(T);
  if (!amount) return null;
  const bank = bankOfMail(m.from), acct = acctOf(T);
  let type = null, merchant = "";
  if (/payment received on your .{0,30}credit card|payment confirmation on your .{0,30}credit card|card payment received|towards your .{0,30}credit card|received payment of .{0,40}credit card|have received payment/.test(L)){ type = "transfer"; merchant = "Card bill payment"; }
  else if (/(we have|we've) received your payment|thank you for your payment|payment (of .{0,25})?received.{0,30}thank/.test(L) && !/credit card|card (bill|dues)/.test(L)){
    type = "debit"; merchant = platformOf(bank !== "Email" ? bank : String(m.from || "").replace(/<.*$/, "")) || "Payment";
  }
  else if (/payment received for (your )?(jio|airtel)|thank you for (the )?payment of .{0,30}(jio|airtel)/.test(L)){ type = "debit"; merchant = /airtel/.test(L) ? "Airtel" : "Jio"; }
  else if (/\brefund/.test(L)){
    if (!/(initiated|processed|credited|added|successful)/.test(L)) return null;
    type = "credit"; merchant = (T.match(/refund (?:of \S+ )?for ([^|.]+?)(?: is| has| was|\.|\||$)/i) || [])[1] || "Refund";
  }
  else if (/credited to (the )?destination account|has been transferred to|sent to .{0,20}account|neft transaction|imps transaction/.test(L) && !/credited to your/.test(L)){
    type = "debit"; merchant = (T.match(/beneficiary(?: name)?:?\s*([A-Za-z][A-Za-z .]{2,30})/i) || [])[1] || "Bank transfer";
  }
  else if (/used for a transaction of|\bspent\b|paid successfully|payment successful|has been debited|debited (from|by|for|with)|purchase of|thank you for using .{0,30}card/.test(L)){
    type = "debit";
    merchant = (T.match(/info:\s*([^|]+?)\.?\s+the available/i) || [])[1]
      || (T.match(/merchant name:?\s*(.+?)\s+(?:axis|date|card|\|)/i) || [])[1]
      || (S.match(/payment successful for (.+)/) ? m.subject.replace(/payment successful for/i, "").trim() : "")
      || (T.match(/\b(?:at|to|towards)\s+([A-Za-z][\w&' .-]{2,40}?)(?=\s+(?:on|ref|via|avl|using|from)\b|[.,|])/i) || [])[1]
      || (bank + " card spend");
  }
  else if (/has been credited|successfully loaded with|credited to your|deposited|salary|you have received/.test(L)){
    type = "credit"; merchant = /pluxee|meal card/.test(L) ? "Pluxee meal card" : (T.match(/(?:from|by)\s+([A-Za-z][A-Za-z .]{2,30}?)(?=\s+(?:on|ref|via)\b|[.,|])/i) || [])[1] || bank + " credit";
  }
  else return null;
  merchant = String(merchant).replace(/\s+/g, " ").trim().slice(0, 50);
  const platform = type === "transfer" ? "Card bills" : / card spend$/i.test(merchant) ? bank + " card (no shop name)" : platformOf(merchant);
  return tag({ id: "g:" + m.id, src: "Gmail", amount, type, merchant: title(merchant), platform, cat: catOf(type, (merchant + " " + L)), bank, acct, date: m.date }, merchant + " " + L + " " + (m.from || ""));
}

/* ======================= SMS parser ======================= */
const SMS_BANKS = { BOIIND: "Bank of India", BOISMS: "Bank of India", CBSSBI: "SBI", SBIPSG: "SBI", SBMSMS: "SBM", CENTBK: "Central Bank", IOBCHN: "Indian Overseas", IOBBNK: "Indian Overseas", UCOBNK: "UCO Bank", BANDHN: "Bandhan", RBLBNK: "RBL", RBLCRD: "RBL Card", DBSBNK: "DBS", CITIBK: "Citi", HSBCIN: "HSBC", JUPITR: "Jupiter", FIMONY: "Fi", SLCEIT: "slice", ONECRD: "OneCard", AIRBNK: "Airtel Payments Bank", AIRTLB: "Airtel Payments Bank", IPBMSG: "India Post Payments", IPPBNK: "India Post Payments", EQUTAS: "Equitas", UJJIVN: "Ujjivan", KBLBNK: "Karnataka Bank", KARBNK: "Karnataka Bank", KVBANK: "Karur Vysya", SIBSMS: "South Indian Bank", CSBBNK: "CSB", DHANBK: "Dhanlaxmi", TMBANK: "TMB", PSBANK: "Punjab & Sind", SARASW: "Saraswat", MAHABK: "Bank of Maharashtra", HDFCCC: "HDFC Card", ICICCC: "ICICI Card", AXISCC: "Axis Card", KOTKCC: "Kotak Card", SBIATM: "SBI", BOBCRD: "BOB Card", AUCARD: "AU Card", IDFCCC: "IDFC First Card", PAYZAP: "HDFC", PHONPE: "PhonePe", GPAYIN: "Google Pay", AMZNPY: "Amazon Pay", MOBIKW: "MobiKwik", CREDIN: "CRED", CREDCL: "CRED", HDFCBK: "HDFC", HDFCBN: "HDFC", ICICIB: "ICICI", ICICIT: "ICICI", SBIINB: "SBI", SBIUPI: "SBI", SBICRD: "SBI Card", ATMSBI: "SBI", AXISBK: "Axis", KOTAKB: "Kotak", PAYTMB: "Paytm", IDFCFB: "IDFC First", YESBNK: "Yes Bank", PNBSMS: "PNB", BOBTXN: "Bank of Baroda", CANBNK: "Canara", UNIONB: "Union Bank", INDBNK: "Indian Bank", AUBANK: "AU Bank", FEDBNK: "Federal", AMEXIN: "Amex", SCBANK: "StanChart", INDUSB: "IndusInd", IDBIBK: "IDBI" };
const bankOfSms = f => { const c = String(f || "").toUpperCase().replace(/^[A-Z]{2}-/, "").replace(/-[A-Z]$/, ""); return SMS_BANKS[c] || c; };
/* CRED, card bills, own transfers */
const CRED_RE = /\bcred\b|cred\.club|dreamplug|cred@|@cred/;
const CARDPAY_RE = /credit ?card (bill )?(payment|dues)|\bcc ?(bill|payment|pymt)\b|card ?dues|ccbill|card bill payment/;
const NONBILL_RE = /\brent\b|maintenance|education|tuition|school|college|society|landlord/;
const XFER_RE = /\bneft\b|\bimps\b|\brtgs\b|\bupi\b|transfer|sent to|received from|\bvpa\b/;
const tag = (t, hay) => { if (!t) return t; hay = String(hay).toLowerCase();
  if (t.type === "debit" && (CRED_RE.test(hay) || CARDPAY_RE.test(hay))){
    if (NONBILL_RE.test(hay)){ const k = (hay.match(/\b(rent|maintenance|education|tuition|school|college)\b/) || [])[1] || "rent";
      t.cat = /rent|maintenance|society|landlord/.test(k) ? "Rent" : "Education";
      if (CRED_RE.test(hay)){ t.platform = "CRED"; t.merchant = k.charAt(0).toUpperCase() + k.slice(1) + " via CRED"; } }
    else { t.billPay = true; t.viaCred = CRED_RE.test(hay); }
  }
  if (t.type === "credit"){
    t.cat = /refund/.test(hay) ? "Refunds" : /reversal|reversed/.test(hay) ? "Reversals" : /pluxee|meal card/.test(hay) ? "Meal card"
      : /salary|\bsal\b|payroll/.test(hay) ? "Salary" : /interest/.test(hay) ? "Interest" : /cashback/.test(hay) ? "Cashback"
      : /\bupi\b|vpa|@|from|by /.test(hay) && !/^money received$/i.test(t.merchant) ? "From people" : "Money received";
  }
  t.xfer = XFER_RE.test(hay);
  if (t.type === "debit" && !/debit ?card|debitcard|atm card/.test(hay)
      && (/credit ?card|creditcard|\bcc\b|\bslice\b|onecard|\bamex\b|using .{0,30}\bcard\b|\bcard (xx|ending|no\.?)/.test(hay) || /card$/i.test(t.bank || ""))) t.cc = true;
  const r = hay.match(/(?:upi ?ref(?:erence)?|\bref(?:erence)?|\brrn|\butr|txn ?(?:id|no)|transaction (?:id|no|ref(?:erence)?))(?:\s*(?:no\.?|number|#|:|-))*\s*([a-z0-9]*\d[a-z0-9]*)/);
  if (r && r[1].length >= 6) t.ref = r[1];
  t.ids = [t.id];
  return t; };
/* words that mean money actually moved (vs. reminders, offers, requests) */
const DONE_RE = /\b(debited|credited|deducted|spent|withdrawn|deposited|charged|sent)\b|\b(purchase|payment)\b[^\n]{0,80}\b(processed|confirmed|successful)\b|\bused (at|on|for)\b|\b(dr|cr)\b\.?\s*(inr|rs|₹)|\b(debit|credit)\s*[:\-]?\s*(inr|rs|₹|of|with)/;
/* never transactions, whatever else they say */
const HARD_SKIP = /\botp\b|otp\s*\d|one[- ]time password|verification code|safekey|\bpayment request\b|collect request|\bhas requested\b|requesting payment|request(ed)? money|requests? rs|\bdeclined\b|\bfailed\b|unsuccessful|could not be (processed|completed)|not been processed|will be (auto[- ]?)?debited|to be debited|will be (charged|deducted)|is blocked in your|pre-?approved|apply now|credited to (the )?beneficiary|retention of funds|interest .{0,25}paid on your .{0,25}deposit|\bumrn\b|nach mandate|e-?mandate|mandate (is |has been )?(successfully )?(created|registered|set)|^reminder|\breminder:|offer valid|t&c apply|\bget (cr|rs|inr|₹)|no salary credit|avoid (service|penal) charges?/;
/* reminders / offers: skip unless money clearly moved */
const SOFT_SKIP = /\bis due\b|\bdue on\b|due date|payment due|min(imum)?\.? (amt|amount) due|in arrears|overdue|ignore if (already )?paid|statement|\boffer\b|cashback up ?to|e-?voucher|smart ?emi|into emi|\bmandate\b/;
/* paying a credit card bill (from a bank, CRED, BBPS…): a Card bill, never spend */
const CARD_PAY_RE = /payment (of .{0,30})?(has been )?(successfully )?(received|credited|realised|realized) .{0,60}(credit ?card|card account|card (no|ending)|bobcard|creditcard)|received .{0,40}towards your .{0,40}card|card (bill|dues) (payment )?(of .{0,25})?received|payment .{0,45}credited (to|towards) your .{0,40}card|received your payment of .{0,40}towards your .{0,40}card|repayment of .{0,30}received|credited to your card account|thank you for (your |the )?payment of .{0,40}(credit ?card|card ending)/;
const CUR = "(inr|rs|₹|usd|eur|gbp|aed|sgd|aud|cad|chf|jpy|sar|qar|thb)";
/* "Rs.50" = ₹50, "Rs..50" = ₹0.50, "USD .28" = 0.28 */
const AMT_RE = new RegExp("(?:^|[^a-z])" + CUR + "(?![a-z])[:]*(?:\\.(\\.\\d{1,2})(?![\\d.])|\\s+(\\.\\d{1,2})(?![\\d.])|[\\s:]*\\.?\\s*(\\d[\\d,]*(?:\\.\\d+)?))", "gi");
function amountsIn(body){
  const out = []; let m; AMT_RE.lastIndex = 0;
  while ((m = AMT_RE.exec(body))){
    const before = body.slice(Math.max(0, m.index - 30), m.index + 1).toLowerCase();
    const v = parseFloat((m[2] || m[3] || m[4] || "").replace(/,/g, ""));
    if (!(v > 0) || v > 1e8) continue;
    out.push({ v, at: m.index, cur: /^(inr|rs|₹)$/i.test(m[1]) ? "" : m[1].toUpperCase(), bal: /\b(bal|balance|limit|lmt|avl|aval|avbl|avlb|available)(\s*(bal|balance|limit|lmt))?\.?\s*(is|of|amt|:|-)?\s*[:.\-]?\s*.$/.test(before) });
  }
  return out;
}
const DEB_RE = /\b(debited|debit(?!\s*card)|spent|paid|sent|withdrawn|purchase|txn of|transaction of|transaction number|charged|deducted|transferred to|payment of|done at|thank you for using)\b|\bused (at|on|for)\b|\bdr\b|\bpayment\b(?=[^\n]{0,60}\bconfirmed)|\bpurchase\b/;
const CRE_RE = /\b(credited|credit(?!\s*card|\s*limit|\s*score)|received|deposited|refund(ed)?|reversed|reversal|cashback)\b|\bcr\b/;
function parseSms(s){
  const body = String(s.body || "").normalize("NFKC").replace(/\s+/g, " "), from = s.from || "";
  if (!/[A-Za-z]/.test(from) || /^\+?\d[\d\s-]{6,}$/.test(from)) return null;
  const l0 = body.toLowerCase();
  if (HARD_SKIP.test(l0)) return null;
  { const cv = l0.search(/\bconvert\b.{0,80}\b(smart ?emi|emi)\b/), am = l0.search(/(inr|rs\.?|₹)\s*[\d.]/); if (cv >= 0 && (am < 0 || cv < am)) return null; }   // "Convert Rs.3619 to EMI" is an offer; "…spent. Convert to EMI?" is a real spend
  if (SOFT_SKIP.test(l0) && !DONE_RE.test(l0)) return null;
  /* ignore the "Bal INR 9,000 CR" style balance tail when deciding in or out */
  const l = l0.replace(/(avl|aval|avbl|available|final|updated)?\.?\s*(bal|balance|limit|lmt)\.?[^a-z\d]{0,12}(inr|rs\.?|₹)?\s*[\d,]+(\.\d+)?\s*(cr|dr)?\b/g, " ");
  let type = null, merchant = "";
  if (CARD_PAY_RE.test(l)) type = "transfer";
  else if (/debited .{0,70}(&|and) (acct|a\/c|account) .{0,15}(is )?credited/.test(l)) { type = "debit"; const to = body.match(/(?:&|and)\s+(?:acct|a\/c|account)\s*(?:no\.?)?\s*([x*\d]{3,})/i); merchant = "To account ··" + (to ? to[1].replace(/\D/g, "").slice(-4) : ""); }
  else if (/your (neft|imps|rtgs|upi) (transaction|transfer|payment).{0,140}credited to/.test(l)) { type = "debit"; merchant = (body.match(/\bof\s+([A-Za-z][A-Za-z .]{2,40}?)\s+on\b/i) || [])[1] || "Bank transfer"; }
  else if (/(has been|been|is|was) reversed|credited back|reversal (of|for)|reversed and credited/.test(l) && !/will be reversed/.test(l)) type = "credit";
  else if (/\bhas received (rs|inr|₹)/.test(l) && /from your (a\/c|acct|account)/.test(l)) { type = "debit"; merchant = (body.match(/([A-Za-z][\w&'. -]{1,60}?)\s+has received/i) || [])[1] || ""; merchant = merchant.replace(/^dear customer,?\s*/i, ""); }
  else if (/(sent|transferred|added) to your .{0,25}(a\/c|acct|account|bank|wallet)/.test(l) && !/from your/.test(l)) type = "credit";
  else {
    const d = l.search(DEB_RE), c = l.search(CRE_RE);
    if (d >= 0 && (c < 0 || d < c)) type = "debit"; else if (c >= 0) type = "credit"; else return null;
  }
  /* the amount: the one closest to the words that say money moved, never the balance or limit */
  const cands = amountsIn(body).filter(x => !x.bal);
  let amt = null;
  if (cands.length){
    const verbAt = Math.max(0, (type === "credit" ? l.search(CRE_RE) : l.search(DEB_RE)));
    amt = cands.slice().sort((x, y) => Math.abs(x.at - verbAt) - Math.abs(y.at - verbAt))[0];
  } else {
    const m2 = body.match(/\b(?:debited|credited|paid|spent|sent)\s+(?:by|for|with|of)?\s*([\d,]+(?:\.\d{1,2})?)\b/i);
    if (m2) amt = { v: parseFloat(m2[1].replace(/,/g, "")), cur: "" };
  }
  if (!amt || !(amt.v > 0)) return null;
  const amount = amt.v;
  if (!merchant){
    const vpa = body.match(/(?:to|from|vpa)\s+([a-z0-9._-]{3,}@[a-z]{2,})/i);
    if (vpa) merchant = vpa[1].split("@")[0].replace(/[._-]+/g, " ");
  }
  /* the shop or person: try the words that usually name them, in order of how reliable they are */
  const stop = /^(rs|inr|a\/?c|ac|acct|account|your|card|bank|you|date|the|upi|neft|imps|rtgs|mb|mob|transfer|merchant|dispute|details|more|assistance|registered|customer)\b/i;
  const clean = c => String(c || "").replace(/\b(a\/c|ac|acct|xx+\d*|[x*]{2,}\d*)\b.*$/i, "").replace(/^(neft|imps|rtgs|upi)[\s\/-]+/i, "").replace(/\s+/g, " ").trim();
  const ok = c => c.length >= 3 && !stop.test(c) && !/^\d/.test(c) && !/\b(card|a\/c|account|bank|wallet)$/i.test(c) && (c.match(/\d/g) || []).length < c.length / 2;
  const STOPAHEAD = "(?=\\s+(?:on|ref|refno|upi|via|avl|avbl|aval|if|thru|using|from|txn|dated|not|is|with|at|in|and|for)\\b|[.,;(/|]|\\s*-\\s|\\s*$)";
  const grab = re => { for (const mm of body.matchAll(re)){ const c = clean(mm[1]); if (ok(c)) return c; } return ""; };
  if (!merchant && type === "debit") merchant = grab(/;\s*([A-Za-z][A-Za-z0-9&'. -]{2,40}?)\s+credited/gi);
  if (!merchant){
    const info = body.match(/\binfo\s*[:\-]?\s*(?:[a-z]+\/[a-z]+\/\d+\/)?\s*([A-Za-z][A-Za-z0-9&'. -]{2,38}?)(?=\s+on\b|[.,;]|$)/i);
    if (info && ok(clean(info[1]))) merchant = clean(info[1]);
  }
  for (const w of (type === "credit" ? ["from", "by"] : ["at", "to", "towards", "for", "on", "by"])){
    if (merchant) break;
    merchant = grab(new RegExp("\\b" + w + "\\s+([A-Za-z][A-Za-z0-9&'._\\- ]{1,40}?)" + STOPAHEAD, "gi"));
  }
  merchant = clean(merchant);
  if (type === "transfer") merchant = /\bcred\b/i.test(body + " " + from) ? "Card bill via CRED" : "Card bill payment";
  if (!merchant) merchant = type === "credit" ? "Money received" : "Other";
  const platform = type === "transfer" ? "Card bills" : type === "self" ? "Self transfer" : platformOf(merchant);
  const t = tag({ id: "s:" + s.date + ":" + amount, src: "SMS", amount, type, merchant: title(merchant), platform, cat: type === "self" ? "Self transfer" : catOf(type === "self" ? "debit" : type, (merchant + " " + l)), bank: bankOfSms(from), acct: (body.match(/(?:a\/c|ac|acct|account|card)[^\d]{0,14}(\d{3,4})\b/i) || [])[1] || "", date: s.date }, merchant + " " + l);
  if (amt.cur) t.cur = amt.cur;
  return t;
}
window.__ledgerParse = { mail: parseMail, sms: parseSms, merge: l => mergeAll(l) };

/* ======================= merge & dedupe ======================= */
const generic = t => /^(other|card bill payment|money received|refund)$/i.test(t.merchant) || / spend$| credit$/i.test(t.merchant) || t.platform === "Other";
function mergeAll(lists){
  const all = [].concat(...lists).filter(Boolean).map(t => Object.assign({}, t)).sort((a, b) => a.date - b.date);
  const out = [];
  for (const t of all){
    /* the same payment seen twice: same reference number, or the same amount close in time.
       An email and an SMS for one payment can arrive many hours apart, so across sources the window is 24 h (one email per SMS). */
    let twin = null, best = Infinity;
    for (const o of out){
      if (o.type !== t.type || Math.abs(o.amount - t.amount) > 1) continue;
      const seen = o.seen || [o.src], gap = Math.abs(o.date - t.date);
      let same;
      if (o.ref && t.ref) same = o.ref === t.ref || o.ref.endsWith(t.ref) || t.ref.endsWith(o.ref);
      else if (o.acct && t.acct && o.acct !== t.acct) same = false;
      else if (!seen.includes(t.src)) same = gap <= 24 * 3600000;
      else same = gap <= 3 * 3600000;
      if (same && gap < best){ twin = o; best = gap; }
    }
    if (twin){
      // same payment seen twice (e.g. card alert + Razorpay receipt, or email + SMS): keep one, best details
      if (generic(twin) && !generic(t)){ twin.merchant = t.merchant; twin.platform = t.platform; twin.cat = t.cat; }
      if (!twin.acct && t.acct) twin.acct = t.acct;
      if (/Razorpay|Amazon Pay|Email/.test(twin.bank) && !/Razorpay|Amazon Pay|Email/.test(t.bank)) twin.bank = t.bank;
      twin.seen = (twin.seen || [twin.src]).concat(t.src);
      twin.ids = (twin.ids || [twin.id]).concat(t.ids || [t.id]); if (!twin.ref && t.ref) twin.ref = t.ref;
      continue;
    }
    out.push(Object.assign({}, t));
  }
  /* card bill paid from a bank (often via CRED) + the card's "payment received" = one Card bill, not spend */
  const bills = out.filter(t => t.type === "transfer");
  for (const d of out.filter(t => t.type === "debit" && t.billPay)){
    const m = bills.find(b => !b._paired && Math.abs(b.amount - d.amount) <= 1 && Math.abs(b.date - d.date) <= 3 * DAY);
    if (m){ m._paired = true; m.seen = (m.seen || [m.src]).concat(d.seen || [d.src]); m.merchant = d.viaCred ? "Card bill via CRED" : m.merchant; m.from = d.bank + (d.acct ? " ··" + d.acct : ""); d._drop = true; }
    else { d.type = "transfer"; d.merchant = d.viaCred ? "Card bill via CRED" : "Card bill payment"; d.platform = "Card bills"; d.cat = "Card bills"; d.check = true; }
  }
  let res = out.filter(t => !t._drop);
  /* your own money moving between your accounts: same amount out and in within 30 min, different accounts */
  for (const d of res.filter(t => t.type === "debit" && t.xfer)){
    const c = res.find(t => t.type === "credit" && t.xfer && !t._self && Math.abs(t.amount - d.amount) < 0.5 && Math.abs(t.date - d.date) <= 30 * 60000
      && ((d.acct && t.acct && d.acct !== t.acct) || d.bank !== t.bank));
    if (c){ d.type = c.type = "self"; d._self = c._self = true; d.merchant = "To your " + c.bank + (c.acct ? " ··" + c.acct : ""); c.merchant = "From your " + d.bank + (d.acct ? " ··" + d.acct : ""); d.cat = c.cat = "Self transfer"; d.platform = c.platform = "Self transfer"; }
  }
  /* your corrections win */
  const fix = S.ledgerFix || {};
  for (const t of res){
    const f = fix[t.id]; if (!f) continue;
    t.check = false;
    if (f === "spend" && t.type !== "debit"){ t.type = "debit"; t.cat = t.viaCred ? "Rent" : "Other"; t.platform = t.viaCred ? "CRED" : t.platform === "Card bills" ? "Other" : t.platform; t.merchant = t.viaCred ? "Paid via CRED" : t.merchant; }
    if (f === "bill"){ t.type = "transfer"; t.cat = "Card bills"; t.platform = "Card bills"; }
  }
  return res.sort((a, b) => b.date - a.date);
}

/* ======================= data loading ======================= */
S.gmail = S.gmail || [];
const mailCacheKey = a => "hunter.mail2." + a;   // v2: re-read once with the card-bill / CRED / own-transfer rules
try { Object.keys(localStorage).filter(k => k.startsWith("hunter.mail.")).forEach(k => localStorage.removeItem(k)); } catch (e) {}
let smsTx = [], status = { loading: false, msg: "", errors: [] }, LEDGER = [], lastLists = [];
/* The private key goes in the request body (POST), not the web address, so it never lands in logs or history
   (security check, 2026-12-06). A Gmail link script not yet updated has no POST handler: then use the old way once. */
async function gmailFetch(u, k, since){
  try {
    const r = await fetch(u, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ key: k, since: since }), credentials: "omit" });
    const j = JSON.parse(await r.text());
    if (j && typeof j.ok === "boolean") return j;
  } catch (e) {}
  return (await fetch(u + "?key=" + encodeURIComponent(k) + "&since=" + since, { credentials: "omit" })).json();
}
async function syncMail(acc){
  const c = LS.get(mailCacheKey(acc.a), { last: 0, tx: [] });
  let since = c.last || 0, rounds = 0;
  while (rounds++ < 4){
    const r = await gmailFetch(acc.u, acc.k, since);
    if (!r.ok) throw new Error(r.error || "Gmail link error");
    const map = new Map(c.tx.map(t => [t.id, t]));
    for (const m of r.items){ const t = parseMail(m); if (t) map.set(t.id, t); }
    c.tx = [...map.values()].filter(t => t.date > Date.now() - 200 * DAY);
    c.last = Math.max(c.last || 0, ...r.items.map(m => m.date), Date.now() - 60000);
    if (!r.more) break;
    since = c.last;
  }
  LS.set(mailCacheKey(acc.a), c);
  return c.tx;
}
async function loadAll(force){
  if (status.loading) return;
  status = { loading: true, msg: "Updating…", errors: [] }; paint();
  const lists = [];
  for (const acc of S.gmail){
    const cached = LS.get(mailCacheKey(acc.a), { last: 0, tx: [] }).tx;
    try{ lists.push((force || !cached.length || Date.now() - (LS.get(mailCacheKey(acc.a), {}).last || 0) > 30 * 60000) ? await syncMail(acc) : cached); }
    catch(e){ lists.push(cached); status.errors.push(acc.a + ": " + e.message); }
  }
  if (typeof NATIVE !== "undefined" && NATIVE){
    try{
      const since = new Date(); since.setMonth(since.getMonth() - MONTHS); since.setDate(1); since.setHours(0, 0, 0, 0);
      smsTx = (await hp("sms", { limit: 6000, since: since.getTime() })).map(parseSms).filter(Boolean);
    }catch(e){ if (e.message === "permission_denied") status.errors.push("SMS: permission needed"); }
    lists.push(smsTx);
  }
  lastLists = lists; LEDGER = mergeAll(lists);
  status.loading = false; status.at = Date.now(); paint();
}

/* ======================= UI ======================= */
const box = document.createElement("div"); box.id = "ledgerBox";   // shown in Tools → Spends
document.head.insertAdjacentHTML("beforeend", `<style>
#ledgerBox{margin-bottom:12px;--out:#f47230;--in:#257de0}
:root[data-theme="dark"] #ledgerBox{--out:#e76624;--in:#338ced}
.lg-tiles{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
.lg-tile{background:var(--panel2);border-radius:14px;padding:11px 12px}
.lg-tile .k{font-size:12.5px;color:var(--muted);display:flex;align-items:center;gap:6px}
.lg-tile .v{font:700 21px var(--head);margin-top:2px;font-variant-numeric:tabular-nums}
.sw{width:10px;height:10px;border-radius:3px;display:inline-block}
.lg-legend{display:flex;gap:14px;font-size:12.5px;color:var(--muted);margin:2px 0 8px}
.lg-legend span{display:flex;align-items:center;gap:6px}
.lg-months{display:flex;align-items:flex-end;gap:10px;height:150px;border-bottom:1px solid var(--line);padding:0 2px}
.lg-month{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;border:0;background:none;padding:0;color:var(--text)}
.lg-month .bars{flex:1;display:flex;align-items:flex-end;justify-content:center;gap:2px}
.lg-month .bars i{display:block;width:42%;max-width:20px;border-radius:4px 4px 0 0;min-height:2px}
.lg-month.sel .bars{background:var(--soft);border-radius:8px 8px 0 0}
.lg-mlbl{display:flex;gap:10px;padding:5px 2px 0}.lg-mlbl span{flex:1;text-align:center;font-size:11.5px;color:var(--muted)}
.lg-cap{font-size:13px;color:var(--muted);min-height:18px;margin-top:6px}
.lg-row{display:flex;align-items:center;gap:10px;padding:7px 0;width:100%;background:none;border:0;color:var(--text);text-align:left;font:inherit}
.lg-row .lbl{width:112px;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lg-row .trk{flex:1;height:12px;border-radius:0 6px 6px 0;background:var(--panel2);overflow:hidden}
.lg-row .trk i{display:block;height:100%;border-radius:0 6px 6px 0;background:var(--out)}
.lg-row .amt{width:96px;text-align:right;font-size:13.5px;font-variant-numeric:tabular-nums}
.lg-row .pct{width:38px;text-align:right;font-size:12px;color:var(--muted)}
.lg-row.on .lbl{font-weight:700}
.lg-tools{display:flex;gap:8px;align-items:center;margin-bottom:8px}
.lg-tools input{flex:1;padding:9px 12px;border-radius:12px}
.lg-day{font:600 12.5px var(--head);color:var(--muted);padding:12px 0 4px;border-bottom:1px solid var(--line)}
.lg-tx{display:grid;grid-template-columns:1fr auto;gap:2px 10px;padding:9px 0;border-bottom:1px solid var(--line)}
.lg-tx b{font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lg-tx .v{text-align:right;font-weight:700;font-variant-numeric:tabular-nums;display:flex;align-items:center;gap:6px;justify-content:flex-end}
.lg-tx .s{font-size:12px;color:var(--muted);grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap}
.lg-tag{background:var(--soft);padding:1px 8px;border-radius:9px}
.lg-empty{padding:16px 0;color:var(--muted);font-size:14px}
</style>`);

let view = { mk: null, month: null, filter: "all", platform: null, cat: null, q: "", show: 40 };   // mk: the one month on screen (null = this month)
const monthKey = t => { const d = new Date(t); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
const monthLbl = k => new Date(k + "-01T12:00:00").toLocaleDateString([], { month: "short" });
function periodRange(){
  const now = new Date(), k = view.mk || monthKey(now), [y, m] = k.split("-").map(Number);
  return [new Date(y, m - 1, 1).getTime(), new Date(y, m, 1).getTime()];
}
const shiftMonth = (k, d) => { const [y, m] = k.split("-").map(Number); return monthKey(new Date(y, m - 1 + d, 1)); };
function bars(entries, total, attr, on){
  const max = entries.length ? entries[0][1] : 1;
  return entries.map(([k, v]) => `<button class="lg-row ${on === k ? "on" : ""}" ${attr}="${esc(k)}"><span class="lbl">${esc(k)}</span><span class="trk"><i style="width:${Math.max(2, v / max * 100)}%"></i></span><span class="amt">${inr(v)}</span><span class="pct">${total ? Math.round(v / total * 100) + "%" : ""}</span></button>`).join("");
}
function fixTx(id){
  const t = LEDGER.find(x => x.id === id); if (!t) return;
  const d = document.createElement("div"); d.className = "xp-sheet"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "What was this payment?");
  d.innerHTML = `<div><h3 style="margin:0 0 6px">${inr(t.amount)} to CRED</h3><div class="sub">${new Date(t.date).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · ${esc(t.bank)}${t.acct ? " ··" + esc(t.acct) : ""}. No matching card "payment received" message was found. What was it?</div>
    <div class="inline" style="margin-top:12px"><button class="btn primary" data-v="bill">Card bill</button><button class="btn" data-v="spend">Spend (rent, shopping…)</button><button class="btn" data-x>Cancel</button></div></div>`;
  d.onclick = ev => { if (ev.target === d) d.remove(); };
  d.querySelector("[data-x]").onclick = () => d.remove();
  d.querySelectorAll("[data-v]").forEach(b => b.onclick = () => { S.ledgerFix = Object.assign({}, S.ledgerFix, { [id]: b.dataset.v }); saveS(); d.remove(); LEDGER = mergeAll(lastLists); paint(); toast(b.dataset.v === "bill" ? "Marked as card bill" : "Marked as spend"); });
  document.body.appendChild(d);
}
function paint(){
  const connected = S.gmail.length > 0, native = typeof NATIVE !== "undefined" && NATIVE;
  if (!connected && !native){
    box.innerHTML = `<div class="card"><h3>Ledger</h3><div class="sub">See money in and out, where you spend most, and every transaction, from your Gmail bank emails and (in the Android app) bank SMS.</div>
      <div class="inline"><button class="btn primary" id="lgConnect">Connect Gmail</button></div></div>`;
    box.querySelector("#lgConnect").onclick = () => { document.querySelector('nav button[data-v="setView"]').click(); setTimeout(() => document.getElementById("gmailCard").scrollIntoView({ behavior: "smooth" }), 150); };
    return;
  }
  const [a, b] = periodRange(), nowK = monthKey(Date.now()), curK = view.mk || nowK, oldestK = shiftMonth(nowK, -(MONTHS - 1));
  let inP = LEDGER.filter(t => t.date >= a && t.date < b);
  const out = inP.filter(t => t.type === "debit"), inn = inP.filter(t => t.type === "credit"), bills = inP.filter(t => t.type === "transfer"), selfs = inP.filter(t => t.type === "self");
  const inSrc = Object.entries(inn.filter(t => !t.cur).reduce((o, t) => (o[t.cat] = (o[t.cat] || 0) + t.amount, o), {})).sort((x, y) => y[1] - x[1]);
  const sum = l => l.reduce((s, t) => s + (t.cur ? 0 : t.amount), 0);   // foreign-currency spends are shown, not added to ₹ totals
  const tOut = sum(out), tIn = sum(inn), tBills = sum(bills);
  /* what actually left your bank accounts this month: bank/UPI/debit-card payments + card bills paid (card purchases are paid later, via the bill) */
  const tCard = sum(out.filter(t => t.cc)), tBank = tOut - tCard, tLeft = tBank + tBills;
  // groupings (spend only)
  const group = f => Object.entries(out.filter(t => !t.cur).reduce((o, t) => (o[f(t)] = (o[f(t)] || 0) + t.amount, o), {})).sort((x, y) => y[1] - x[1]);
  let plats = group(t => t.platform); if (plats.length > 9){ const rest = plats.slice(8).reduce((s, x) => s + x[1], 0); plats = plats.slice(0, 8).concat([["Others", rest]]); }
  const cats = group(t => t.cat), srcs = group(t => t.bank + (t.acct ? " ··" + t.acct : ""));
  // ledger list
  let list = inP;
  if (view.filter === "out") list = out; else if (view.filter === "in") list = inn; else if (view.filter === "bills") list = bills; else if (view.filter === "self") list = selfs;
  if (view.platform) list = list.filter(t => view.platform === "Others" ? !plats.slice(0, 8).some(p => p[0] === t.platform) : t.platform === view.platform);
  if (view.cat) list = list.filter(t => t.cat === view.cat);
  if (view.q){ const q = view.q.toLowerCase(); list = list.filter(t => (t.merchant + " " + t.platform + " " + t.bank + " " + t.cat + " " + t.amount).toLowerCase().includes(q)); }
  let lastDay = "";
  const rows = list.slice(0, view.show).map(t => {
    const day = new Date(t.date).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", year: new Date(t.date).getFullYear() !== new Date().getFullYear() ? "numeric" : undefined });
    const head = day !== lastDay ? `<div class="lg-day">${day}</div>` : ""; lastDay = day;
    const sign = t.type === "credit" ? "+" : t.type === "transfer" || t.type === "self" ? "" : "−";
    const sw = t.type === "credit" ? "var(--in)" : t.type === "transfer" ? "var(--muted)" : "var(--out)";
    return head + `<div class="lg-tx"><b>${esc(t.platform !== "Other" && t.platform !== t.merchant && t.type !== "transfer" ? t.platform + " · " + t.merchant : t.merchant)}</b><span class="v"><i class="sw" style="background:${sw}"></i>${sign}${t.cur ? esc(t.cur) + " " + t.amount.toLocaleString("en-IN") : inr(t.amount)}</span>
      <span class="s">${t.check ? `<button class="lg-tag" data-fix="${esc(t.id)}" style="border:1px solid var(--bad);color:var(--bad);background:none">CRED: check</button>` : ""}<span class="lg-tag">${esc(t.cat)}</span>${t.from ? `<span>from ${esc(t.from)}</span>` : ""}<span>${esc(t.bank)}${t.acct ? " ··" + esc(t.acct) : ""}</span><span>${new Date(t.date).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span><span>via ${esc((t.seen || [t.src]).filter((v, i, x) => x.indexOf(v) === i).join(" + "))}</span></span></div>`;
  }).join("");
  const filtersOn = view.platform || view.cat || view.q || view.filter !== "all";
  box.innerHTML = `
  <div class="card">
    <div style="display:flex;align-items:center;gap:8px"><h3 style="margin:0;flex:1">Ledger</h3><button class="btn" id="lgRefresh">${status.loading ? "Updating…" : "Refresh"}</button></div>
    <div class="sub" style="margin:4px 0 10px">${[S.gmail.length ? S.gmail.length + " Gmail account" + (S.gmail.length > 1 ? "s" : "") : "", native ? "bank SMS" : ""].filter(Boolean).join(" + ")}${status.at ? " · updated " + new Date(status.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : ""}${status.errors.length ? `<br><span style="color:var(--bad)">${esc(status.errors.join(" · "))}</span>` : ""}</div>
    <div class="xp-nav" style="display:flex;align-items:center;justify-content:space-between;margin:4px 0 10px">
      <button class="chipb" id="lgPrev" aria-label="Previous month" ${curK <= oldestK ? "disabled" : ""}>‹</button>
      <b style="font-size:17px">${new Date(a + 12 * 3600000).toLocaleDateString([], { month: "long", year: "numeric" })}</b>
      <button class="chipb" id="lgNext" aria-label="Next month" ${curK >= nowK ? "disabled" : ""}>›</button></div>
    <div class="lg-tiles">
      <div class="lg-tile"><div class="k"><i class="sw" style="background:var(--out)"></i>Money out</div><div class="v">${inr(tOut)}</div><div class="sub">${out.length} payment${out.length === 1 ? "" : "s"}</div></div>
      <div class="lg-tile"><div class="k"><i class="sw" style="background:var(--in)"></i>Money in</div><div class="v">${inr(tIn)}</div><div class="sub">${inn.length} credit${inn.length === 1 ? "" : "s"}</div></div>
      <div class="lg-tile" style="grid-column:1/-1"><div class="k">Left your bank</div><div class="v">${inr(tLeft)}</div><div class="sub">${inr(tBank)} paid from your bank (UPI, debit card…) + ${inr(tBills)} card bills paid${tCard ? ` · ${inr(tCard)} on credit cards this month is paid with next month's bill` : ""}</div></div>
      <div class="lg-tile"><div class="k">Net</div><div class="v">${inr(tIn - tOut)}</div><div class="sub">${tIn - tOut >= 0 ? "more in than out" : "more out than in"}</div></div>
      <div class="lg-tile"><div class="k">Card bills paid</div><div class="v">${inr(tBills)}</div><div class="sub">not counted as spend${bills.some(t => t.check) ? ` · <span style="color:var(--bad)">${bills.filter(t => t.check).length} to check</span>` : ""}</div></div>
    </div>
  </div>
  ${inSrc.length ? `<div class="card" style="margin-top:10px;--out:var(--in)"><h3>Money in, by source</h3>${bars(inSrc, tIn, "data-ins", null)}${selfs.length ? `<div class="hint">${(n => n + (n === 1 ? " transfer" : " transfers"))(Math.ceil(selfs.length / 2))} between your own accounts ${selfs.length > 2 ? "are" : "is"} left out of money in and money out.</div>` : ""}</div>` : ""}
  ${plats.length ? `<div class="card" style="margin-top:10px"><h3>Where you spend most</h3>${bars(plats, tOut, "data-pl", view.platform)}<div class="hint">Share of money out. Tap a platform to see its payments.</div></div>` : ""}
  ${cats.length ? `<div class="card" style="margin-top:10px"><h3>By category</h3>${bars(cats, tOut, "data-ct", view.cat)}</div>` : ""}
  ${srcs.length ? `<div class="card" style="margin-top:10px"><h3>By card or account</h3>${bars(srcs, tOut, "data-src", null)}</div>` : ""}
  <div class="card" style="margin-top:10px">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><h3 style="margin:0;flex:1">Transactions</h3><button class="btn" id="lgCsv">Export CSV</button></div>
    <div class="lg-tools"><input id="lgQ" placeholder="Search: Swiggy, 500, ICICI…" value="${esc(view.q)}"></div>
    <div class="seg" id="lgF">${[["all", "All"], ["out", "Out"], ["in", "In"], ["bills", "Card bills"]].concat(selfs.length ? [["self", "Own transfers"]] : []).map(([k, v]) => `<button data-f="${k}" class="${view.filter === k ? "on" : ""}">${v}</button>`).join("")}</div>
    ${filtersOn ? `<div class="inline"><span class="sub" style="flex:1">${list.length} transactions · ${[view.platform, view.cat].filter(Boolean).map(esc).join(", ")}</span><button class="btn" id="lgClear">Clear filters</button></div>` : ""}
    <div>${rows || `<div class="lg-empty">${status.loading ? "Reading your transactions…" : "No transactions for this view."}</div>`}</div>
    ${list.length > view.show ? `<div class="inline"><button class="btn" id="lgMore">Show more (${list.length - view.show} left)</button></div>` : ""}
    <div class="hint">🔒 Read from your Gmail and SMS on this phone only. Nothing is sent to any AI. Same payment seen in two places is counted once.</div>
  </div>`;
  const $b = s => box.querySelector(s);
  $b("#lgRefresh").onclick = () => loadAll(true);
  $b("#lgPrev").onclick = () => { view.mk = shiftMonth(curK, -1); view.show = 40; paint(); };
  $b("#lgNext").onclick = () => { const n = shiftMonth(curK, 1); view.mk = n >= nowK ? null : n; view.show = 40; paint(); };
  box.querySelectorAll("[data-pl]").forEach(x => x.onclick = () => { view.platform = view.platform === x.dataset.pl ? null : x.dataset.pl; view.filter = "out"; paint(); $b(".lg-tools").scrollIntoView({ behavior: "smooth", block: "start" }); });
  box.querySelectorAll("[data-ct]").forEach(x => x.onclick = () => { view.cat = view.cat === x.dataset.ct ? null : x.dataset.ct; view.filter = "out"; paint(); });
  box.querySelectorAll("#lgF button").forEach(x => x.onclick = () => { view.filter = x.dataset.f; paint(); });
  box.querySelectorAll("[data-ins]").forEach(x => x.onclick = () => { view.filter = "in"; view.q = x.dataset.ins; paint(); });
  box.querySelectorAll("[data-fix]").forEach(x => x.onclick = () => fixTx(x.dataset.fix));
  const q = $b("#lgQ"); q.oninput = () => { view.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { const pos = q.selectionStart; paint(); const n = $b("#lgQ"); n.focus(); n.setSelectionRange(pos, pos); }, 250); };
  const cl = $b("#lgClear"); if (cl) cl.onclick = () => { Object.assign(view, { filter: "all", platform: null, cat: null, q: "", month: null }); paint(); };
  const mo = $b("#lgMore"); if (mo) mo.onclick = () => { view.show += 60; paint(); };
  $b("#lgCsv").onclick = () => {
    const head = ["Date", "Time", "Type", "Amount", "Platform", "Description", "Category", "Bank/Card", "Source"];
    const csvRows = list.map(t => { const d = new Date(t.date); return [d.toLocaleDateString("en-GB"), d.toLocaleTimeString("en-GB"), t.type === "debit" ? "Out" : t.type === "credit" ? "In" : "Card bill", t.amount.toFixed(2), t.platform, t.merchant, t.cat, t.bank + (t.acct ? " " + t.acct : ""), (t.seen || [t.src]).join("+")]; });
    const cell = v => { let x = String(v); if (/^[=+\-@\t\r]/.test(x) && !/^-?\d+(\.\d+)?$/.test(x)) x = "'" + x; return '"' + x.replace(/"/g, '""') + '"'; }; // stops spreadsheet formula tricks
    const csv = [head].concat(csvRows).map(r => r.map(cell).join(",")).join("\n");
    downloadBlob(new Blob([csv], { type: "text/csv" }), "hunter-ledger-" + new Date().toISOString().slice(0, 10) + ".csv");
  };
}

/* ======================= Settings: Gmail accounts ======================= */
const setV = document.getElementById("setView");
const card = document.createElement("div"); card.className = "card"; card.id = "gmailCard"; card.style.marginBottom = "10px";
const app = setV.querySelector(".card"); app ? app.after(card) : setV.prepend(card);
function paintSettings(){
  card.innerHTML = `<h3>Gmail ledger</h3>
    ${S.gmail.length ? S.gmail.map((g, i) => { const c = LS.get(mailCacheKey(g.a), { last: 0, tx: [] });
      return `<div class="perm" style="display:flex;align-items:center;gap:8px;padding:8px 0;border-top:${i ? "1px solid var(--line)" : "0"}"><span style="flex:1">${esc(g.a)}<div class="sub">${c.tx.length} transactions${c.last ? " · synced " + new Date(c.last).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : ""}</div></span><button class="btn danger" data-rm="${i}">Remove</button></div>`; }).join("")
      : '<div class="sub">No Gmail account connected yet.</div>'}
    <label>Add account: paste the code from your HUNTER Gmail link page</label>
    <input id="gmCode" placeholder="HUNTER-GMAIL:…">
    <div class="inline"><button class="btn primary" id="gmAdd">Add account</button></div>
    <div class="res" id="gmRes"></div>
    <div class="hint">The code comes from the small Google script in your own Google account. Your emails go straight from Google to this phone.</div>`;
  card.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { const g = S.gmail[+b.dataset.rm]; if (!confirm("Remove " + g.a + " from the ledger?")) return; localStorage.removeItem(mailCacheKey(g.a)); S.gmail.splice(+b.dataset.rm, 1); saveS(); paintSettings(); loadAll(false); });
  card.querySelector("#gmAdd").onclick = async () => {
    const res = card.querySelector("#gmRes"), raw = card.querySelector("#gmCode").value.trim().replace(/^HUNTER-GMAIL:/, "").replace(/\s+/g, "");
    try{
      const j = JSON.parse(atob(raw.replace(/-/g, "+").replace(/_/g, "/")));
      if (!j.u || !j.k || !j.a) throw new Error("code is incomplete");
      res.style.color = "var(--muted)"; res.textContent = "Checking " + j.a + "…";
      const r = await gmailFetch(j.u, j.k, Date.now() - 2 * DAY);
      if (!r.ok) throw new Error(r.error);
      S.gmail = S.gmail.filter(g => g.a !== j.a).concat([{ u: j.u, k: j.k, a: j.a }]); saveS();
      res.style.color = "var(--ok)"; res.textContent = "✓ Connected " + j.a + ". Reading 6 months of emails (first time takes 1–3 minutes)…";
      paintSettings(); await loadAll(true); paintSettings();
    }catch(e){ res.style.color = "var(--bad)"; res.textContent = "✗ " + (e.message || "That code didn't work. Copy it again from the link page."); }
  };
}
paintSettings();

/* ======================= wire up ======================= */
LEDGER = mergeAll(S.gmail.map(g => LS.get(mailCacheKey(g.a), { tx: [] }).tx));
window.HunterLedger = { list: () => LEDGER };   // read-only, used by Expenses for suggestions
paint();

/* Tools → Spends: the full ledger lives here, not on the Dashboard */
const _rt = renderTools;
renderTools = function(){
  if (currentPanel === "spend"){
    TV.innerHTML = backBtn + '<div class="panel"><h2>💸 Spends</h2></div>';
    TV.querySelector(".panel").appendChild(box);
    bindTools(); paint();
    if (!status.loading && (!status.at || Date.now() - status.at > 5 * 60000)) loadAll(false);
    return;
  }
  _rt();
  if (currentPanel === "home"){
    const g = document.querySelector("#toolsView .tgrid");
    if (g){
      const m = monthKey(Date.now());
      const out = LEDGER.filter(t => t.type === "debit" && !t.cur && monthKey(t.date) === m).reduce((a, t) => a + t.amount, 0);
      g.insertAdjacentHTML("beforeend", `<button class="tile" data-go="spend"><i>💸</i><b>Spends</b><span>${LEDGER.length ? "₹" + Math.round(out).toLocaleString("en-IN") + " out this month" : "Money in & out, by platform"}</span></button>`);
      g.querySelector('[data-go="spend"]').onclick = () => openPanel("spend");
    }
  }
};
if (currentPanel === "home") renderTools();
})();
