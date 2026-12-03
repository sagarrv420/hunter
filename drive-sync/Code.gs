/**
 * HUNTER Expense sync: runs inside YOUR Google account (Google Apps Script, free).
 * Keeps an encrypted copy of your HUNTER expenses in your own Google Drive (folder "HUNTER sync").
 * - Records arrive already encrypted by the phone with your sync passphrase. This script cannot read them.
 * - Requests need a private key that this script creates for itself.
 * - Open the web app URL while signed in to this Google account to see your connection code.
 */
var FOLDER = 'HUNTER sync';
var INDEX = 'hunter-expenses-index.json';

function doGet(e) {
  var key = keyOf();
  var me = Session.getEffectiveUser().getEmail();
  var user = Session.getActiveUser().getEmail();
  if (!user || user.toLowerCase() !== me.toLowerCase()) {
    return HtmlService.createHtmlOutput('<p style="font-family:sans-serif">HUNTER expense sync is running.</p>');
  }
  var code = 'HUNTER-SYNC:' + Utilities.base64EncodeWebSafe(JSON.stringify({ u: ScriptApp.getService().getUrl(), k: key, a: me }));
  var html = '<div style="font-family:sans-serif;max-width:560px;margin:24px auto;padding:0 16px">' +
    '<h2>Connect HUNTER expense sync for ' + me + '</h2>' +
    '<p>Copy this code, then in HUNTER open Tools &rarr; Expenses &rarr; Export &amp; sync and paste it.</p>' +
    '<textarea id="c" readonly style="width:100%;height:120px;font-size:13px">' + code + '</textarea>' +
    '<p><button onclick="var c=document.getElementById(\'c\');c.select();document.execCommand(\'copy\');this.textContent=\'Copied\'" ' +
    'style="font-size:16px;padding:10px 18px">Copy code</button></p>' +
    '<p style="color:#666">Keep this code private. Your expenses are stored encrypted in the Drive folder "' + FOLDER + '".</p></div>';
  return HtmlService.createHtmlOutput(html).setTitle('HUNTER expense sync')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (x) { return json({ ok: false, error: 'bad_request' }); }
  if (!req || req.key !== keyOf()) return json({ ok: false, error: 'bad_key' });
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return json({ ok: false, error: 'busy' });
  try {
    var folder = folderOf(), idx = readIndex(folder);
    if (req.op === 'wipe') {
      var it = folder.getFiles(); while (it.hasNext()) it.next().setTrashed(true);
      return json({ ok: true, wiped: true });
    }
    var accepted = [], conflicts = [];
    (req.changes || []).forEach(function (c) {
      if (!c || !c.kind || !c.id || typeof c.u !== 'number') return;
      var k = c.kind + ':' + c.id, cur = idx.recs[k];
      if (cur && cur.u === c.u && cur.ver === c.ver) { accepted.push(k); return; }
      if (!cur || c.u > cur.u || (c.u === cur.u && c.ver > cur.ver)) {
        idx.seq++;
        var rec = { kind: c.kind, id: c.id, u: c.u, ver: c.ver, del: !!c.del, seq: idx.seq };
        if (c.kind === 'receipt') {                   // big: kept in its own file
          if (cur && cur.f) { try { DriveApp.getFileById(cur.f).setTrashed(true); } catch (x) {} }
          rec.f = c.d ? folder.createFile('r-' + c.id + '.txt', c.d, 'text/plain').getId() : null;
        } else rec.d = c.d;
        idx.recs[k] = rec; accepted.push(k);
      } else conflicts.push(k);                       // the copy in Drive is newer: the phone keeps its version in a conflict log
    });
    writeIndex(folder, idx);
    var since = Number(req.since) || 0, out = [], bytes = 0, more = false;
    var keys = Object.keys(idx.recs).sort(function (a, b) { return idx.recs[a].seq - idx.recs[b].seq; });
    var upTo = since;
    for (var i = 0; i < keys.length; i++) {
      var r = idx.recs[keys[i]];
      if (r.seq <= since) continue;
      var d = r.d;
      if (r.kind === 'receipt' && r.f) { try { d = DriveApp.getFileById(r.f).getBlob().getDataAsString(); } catch (x) { d = null; } }
      bytes += (d || '').length;
      out.push({ kind: r.kind, id: r.id, u: r.u, ver: r.ver, del: r.del, seq: r.seq, d: d });
      upTo = r.seq;
      if (bytes > 8000000) { more = true; break; }
    }
    return json({ ok: true, seq: more ? upTo : idx.seq, more: more, accepted: accepted, conflicts: conflicts, changes: out });
  } finally { lock.releaseLock(); }
}

function keyOf() {
  var props = PropertiesService.getScriptProperties(), key = props.getProperty('KEY');
  if (!key) { key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40); props.setProperty('KEY', key); }
  return key;
}
function folderOf() {
  var it = DriveApp.getFoldersByName(FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER);
}
function readIndex(folder) {
  var it = folder.getFilesByName(INDEX);
  if (!it.hasNext()) return { seq: 0, recs: {} };
  try { return JSON.parse(it.next().getBlob().getDataAsString()); } catch (x) { return { seq: 0, recs: {} }; }
}
function writeIndex(folder, idx) {
  var it = folder.getFilesByName(INDEX), body = JSON.stringify(idx);
  if (it.hasNext()) it.next().setContent(body); else folder.createFile(INDEX, body, 'application/json');
}
function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
/** Run once from the editor to grant Drive access. */
function setup() { Logger.log('Sync folder: ' + folderOf().getName() + ' · key ready: ' + !!keyOf()); }
