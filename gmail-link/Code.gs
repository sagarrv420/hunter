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
  try { req =
