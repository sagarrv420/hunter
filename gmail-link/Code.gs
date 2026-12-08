/**
 * HUNTER Gmail link: runs inside YOUR Google account (Google Apps Script, free).
 * It finds bank / card / UPI / payment emails and returns them to your HUNTER app.
 * - Your data goes only from your Gmail to your own HUNTER app. Nothing is stored elsewhere.
 * - Requests need a private key that this script creates for itself.
 * - Open the web app URL while signed in to this Google account to see your connection code.
 */
var DAYS = 190;          // about 6 months
var MAX_MSGS = 1500;     // safety limit per request

function doGet(e) {
  var key = keyOf();
  var q = (e && e.parameter) || {};
  if (q.key) {                      // old HUNTER versions: key in the web address. Kept so they keep working.
    if (q.key !== key) return json({ ok: false, error: 'bad_key' });
    return json(fetchTx(Number(q.since) || 0));
  }
  // Connection page: shown only to the owner of this Google account.
  var me = Session.getEffectiveUser().getEmail();
  var user = Session.getActiveUser().getEmail();
  if (!user || user.toLowerCase() !== me.toLowerCase()) {
    return HtmlService.createHtmlOutput('<p style="font-family:sans-serif">HUNTER Gmail link is running.</p>');
  }
  var code = 'HUNTER-GMAIL:' + Utilities.base64EncodeWebSafe(JSON.stringify({ u: ScriptApp.getService().getUrl(), k: key, a: me }));
  var html = '<div style="font-family:sans-serif;max-width:560px;margin:24px auto;padding:0 16px">' +
    '<h2>Connect ' + me + ' to HUNTER</h2>' +
    '<p>Copy this code, then in HUNTER open Settings → Gmail ledger → Add account and paste it.</p>' +
    '<textarea id="c" readonly style="width:100%;height:120px;font-size:13px">' + code + '</textarea>' +
    '<p><button onclick="var c=document.getElementById(\'c\');c.select();document.execCommand(\'copy\');this.textContent=\'Copied\'" ' +
    'style="font-size:16px;padding:10px 18px">Copy code</button></p>' +
    '<p style="color:#666">Keep this code private. It lets your HUNTER app read your transaction emails.</p></div>';
  return HtmlService.createHtmlOutput(html).setTitle('HUNTER Gmail link')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** HUNTER sends the key in the request body (POST) so it never sits in a web address or log (security check, 2026-12-06). */
function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (x) { return json({ ok: false, error: 'bad_request' }); }
  if (!req || typeof req.key !== 'string' || req.key !== keyOf()) return json({ ok: false, error: 'bad_key' });
  return json(fetchTx(Number(req.since) || 0));
}

function keyOf() {
  var props = PropertiesService.getScriptProperties(), key = props.getProperty('KEY');
  if (!key) { key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40); props.setProperty('KEY', key); }
  return key;
}

function fetchTx(since) {
  var started = Date.now();
  var after = since ? new Date(since - 2 * 86400000) : new Date(Date.now() - DAYS * 86400000);
  var d = Utilities.formatDate(after, 'Asia/Kolkata', 'yyyy/MM/dd');
  var query = 'after:' + d + ' -category:promotions -category:social (' +
    'subject:(debited OR spent OR "transaction alert" OR "payment successful" OR "paid successfully" OR refund OR credited OR "payment received" OR "payment confirmation" OR "transaction" OR "transfer") ' +
    'OR from:(razorpay.com OR amazonpay.in OR pluxee.in OR paytm.com OR phonepe.com OR icici.bank.in OR icicibank.com OR axis.bank.in OR axisbank.com ' +
    'OR hdfcbank.net OR hdfcbank.com OR hdfc.bank.in OR sc.com OR kotak.bank.in OR kotak.com OR indusind.com OR sbi.co.in OR yesbank.in OR idfcfirstbank.com ' +
    'OR federalbank.co.in OR aubank.in OR cred.club OR jio.com))';
  var items = [], start = 0, more = false;
  while (items.length < MAX_MSGS) {
    var threads = GmailApp.search(query, start, 100);
    if (!threads.length) break;
    for (var i = 0; i < threads.length; i++) {
      var msgs = threads[i].getMessages();
      for (var j = 0; j < msgs.length; j++) {
        var m = msgs[j];
        if (m.getDate() < after) continue;
        var body = m.getPlainBody() || '';
        body = body.replace(/\[[^\]]*\]\([^)]*\)/g, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/[|]/g, ' ').replace(/\s+/g, ' ').slice(0, 1600);
        items.push({ id: m.getId(), from: m.getFrom(), subject: m.getSubject(), date: m.getDate().getTime(), text: body });
      }
    }
    start += threads.length;
    if (Date.now() - started > 240000) { more = true; break; }
  }
  return { ok: true, account: Session.getEffectiveUser().getEmail(), count: items.length, more: more, items: items };
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** Run once from the editor to grant Gmail access and test. */
function testRun() {
  var r = fetchTx(Date.now() - 7 * 86400000);
  Logger.log('Found ' + r.count + ' transaction emails in the last week for ' + r.account);
}
