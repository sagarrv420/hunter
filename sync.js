/* HUNTER Expense sync to YOUR Google Drive (via your own Apps Script, see drive-sync/Code.gs).
   - Every record is encrypted on this phone (AES-GCM, key from your sync passphrase) before it leaves.
   - Local changes are queued; sync runs in the background, retries with backoff and never blocks entry.
   - Newest edit wins; the other version is kept in a conflict log you can restore from. Nothing is silently lost. */
"use strict";
(function(){
const CFG_KEY = "hunter.sync";
const RETRY = [30e3, 120e3, 600e3, 1800e3];
let cfg = LS.get(CFG_KEY, null), aes = null, state = { busy: false, error: "", last: (cfg && cfg.last) || 0, tries: 0 }, timer = null;
const NATIVE_OK = () => typeof NATIVE !== "undefined" && NATIVE;
const b64e = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const X = () => HunterExpenses._internal;
const KINDS = { expense: ["expenses", "expense_id"], rule: ["rules", "recurring_id"], budget: ["budgets", "budget_id"], receipt: ["receipts", "receipt_id"], cat: ["meta", "k"] };

/* ---------- key: derived from the passphrase, kept wrapped by Android Keystore ---------- */
async function deriveRaw(pass, scriptKey){
  const salt = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("hunter-sync|" + scriptKey)));
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 310000 }, base, 256));
}
async function loadKey(){
  if (aes) return aes;
  if (!cfg || !cfg.kw) throw new Error("Sync is not set up");
  let raw;
  if (cfg.kw.startsWith("ks:")) raw = b64d(await hp("keyUnwrap", { data: cfg.kw.slice(3) }));
  else raw = b64d(cfg.kw.slice(4));                                    // browser: no Keystore available
  aes = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  return aes;
}
async function enc(obj){
  const iv = crypto.getRandomValues(new Uint8Array(12)), k = await loadKey();
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(JSON.stringify(obj))));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return b64e(out);
}
async function dec(s){
  const u = b64d(s), k = await loadKey();
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.slice(0, 12) }, k, u.slice(12))));
}
const blobToB64 = b => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(",")[1] || ""); fr.readAsDataURL(b); });

/* ---------- network ---------- */
async function call(body){
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 90000);
  try {
    const r = await fetch(cfg.u, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(Object.assign({ key: cfg.k }, body)), signal: ctl.signal, credentials: "omit" });
    const j = await r.json().catch(() => { throw new Error("Drive link didn't answer. Check its access is set to Anyone."); });
    if (!j.ok) throw new Error(j.error === "bad_key" ? "Sync code no longer matches the script. Paste a new code." : j.error === "busy" ? "Drive is busy, will retry" : (j.error || "sync failed"));
    return j;
  } finally { clearTimeout(t); }
}

/* ---------- one sync round ---------- */
async function syncOnce(){
  await HunterExpenses.whenReady();
  const I = X(), sent = [];
  // 1. collect local changes
  const changes = [];
  for (const [kind, [store, idk]] of Object.entries(KINDS)){
    for (const r of await I.getAll(store)){
      if (kind === "cat" && r.k !== "categories") continue;          // from the meta store only the category list is shared
      if (r.sync_status === "synced" || (kind === "cat" && !r.sync_status)) continue;
      let payload = Object.assign({}, r); delete payload.sync_status;
      if (kind === "receipt"){ delete payload.blob; payload.data = r.blob ? await blobToB64(r.blob) : null; }
      changes.push({ kind, id: r[idk], u: r.updated_at || 0, ver: r.version || 0, del: !!r.is_deleted, d: await enc(payload) });
      sent.push({ store, rec: r });
    }
  }
  // 2. push in batches, then pull everything newer than our cursor
  let cursor = cfg.cursor || 0, accepted = new Set(), conflicts = new Set(), incoming = [];
  const batches = []; let cur = [], size = 0;
  for (const c of changes){ if (cur.length >= 150 || size + c.d.length > 6e6){ batches.push(cur); cur = []; size = 0; } cur.push(c); size += c.d.length; }
  batches.push(cur);
  for (let i = 0; i < batches.length; i++){
    let more = true, first = true;
    while (more){
      const j = await call({ op: "sync", since: cursor, changes: first ? batches[i] : [] });
      first = false;
      j.accepted.forEach(k => accepted.add(k)); j.conflicts.forEach(k => conflicts.add(k));
      incoming = incoming.concat(j.changes); cursor = j.seq; more = !!j.more;
    }
  }
  // 3. mark what Drive accepted (only if unchanged since we read it)
  for (const { store, rec } of sent){
    const kind = Object.keys(KINDS).find(k => KINDS[k][0] === store), idk = KINDS[kind][1], key = kind + ":" + rec[idk];
    if (!accepted.has(key)) continue;
    const now = await I.getOne(store, rec[idk]);
    if (now && now.updated_at === rec.updated_at && now.version === rec.version) await I.put(store, Object.assign(now, { sync_status: "synced" }));
  }
  // 4. apply incoming: newest wins, the losing local copy goes to the conflict log
  const log = (I.META.syncConflicts || []).slice(-50);
  for (const c of incoming){
    const [store, idk] = KINDS[c.kind] || []; if (!store) continue;
    let remote;
    try { remote = c.d ? await dec(c.d) : null; } catch { throw new Error("Can't unlock the synced data: the sync passphrase on this phone is different."); }
    if (!remote) continue;
    const local = await I.getOne(store, c.id);
    const remoteNewer = !local || c.u > (local.updated_at || 0) || (c.u === (local.updated_at || 0) && c.ver > (local.version || 0));
    if (!remoteNewer) continue;
    if (local && local.sync_status !== "synced" && (local.updated_at !== c.u || local.version !== c.ver)){
      const copy = Object.assign({}, local); delete copy.blob;
      log.push({ at: Date.now(), kind: c.kind, id: c.id, kept: "drive", local: copy });
    }
    if (c.kind === "receipt"){ const data = remote.data; delete remote.data; remote.blob = data ? new Blob([b64d(data)], { type: remote.mime_type || "image/jpeg" }) : null; }
    await I.put(store, Object.assign(remote, { sync_status: "synced" }));
  }
  // conflicts where Drive refused our push: Drive's newer copy arrives in "incoming"; keep ours in the log
  for (const { store, rec } of sent){
    const kind = Object.keys(KINDS).find(k => KINDS[k][0] === store), key = kind + ":" + rec[KINDS[kind][1]];
    if (conflicts.has(key) && !log.some(l => l.id === rec[KINDS[kind][1]] && l.local.updated_at === rec.updated_at)){
      const copy = Object.assign({}, rec); delete copy.blob; log.push({ at: Date.now(), kind, id: rec[KINDS[kind][1]], kept: "drive", local: copy });
    }
  }
  await I.setMeta("syncConflicts", log);
  cfg.cursor = cursor; cfg.last = Date.now(); LS.set(CFG_KEY, cfg);
  await I.reload(); await I.runRecurring();
  return { pushed: accepted.size, pulled: incoming.length, conflicts: conflicts.size };
}

async function now(manual){
  if (!cfg || !cfg.kw || state.busy) return;
  if (!navigator.onLine){ state.error = "offline: changes are saved on the phone and will sync when you're back online"; refresh(); return; }
  state.busy = true; refresh();
  try {
    const r = await syncOnce();
    state.error = ""; state.tries = 0; state.last = Date.now();
    if (manual) toast(`Synced · ${r.pushed} sent, ${r.pulled} received${r.conflicts ? `, ${r.conflicts} conflict${r.conflicts > 1 ? "s" : ""} logged` : ""}`);
  } catch (e) {
    state.error = e.name === "AbortError" ? "Drive took too long, will retry" : e.message;
    clearTimeout(timer); timer = setTimeout(() => now(false), RETRY[Math.min(state.tries++, RETRY.length - 1)]);
    if (manual) toast("Sync failed: " + state.error);
  } finally { state.busy = false; refresh(); }
}
function soon(){ if (!cfg || !cfg.kw) return; clearTimeout(timer); timer = setTimeout(() => now(false), 3000); }
function refresh(){ try { X().render(); } catch {} }

/* ---------- setup panel ---------- */
const esc2 = s => esc(String(s || ""));
function panel(){
  if (!cfg || !cfg.kw) return `<div class="sub">Keep an encrypted copy of your expenses in your own Google Drive, and use them on more than one phone. Free, no third-party server.</div>
    <ol class="sub" style="padding-left:18px;margin:8px 0">
      <li>Set up the "HUNTER Expense sync" script in your Google account (Claude can do this for you on your laptop, like the Gmail link).</li>
      <li>Open its link on this phone, tap <b>Copy code</b>, paste it below.</li>
      <li>Choose a sync passphrase. Use the same one on every phone. Without it nobody, including Google, can read the data.</li></ol>
    <textarea id="syCode" rows="2" placeholder="HUNTER-SYNC:…" style="width:100%;box-sizing:border-box;padding:10px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--text);font:inherit"></textarea>
    <input id="syPass" type="password" autocomplete="new-password" placeholder="Sync passphrase (at least 10 characters)" style="width:100%;box-sizing:border-box;margin-top:6px;padding:10px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--text);font:inherit">
    <input id="syPass2" type="password" autocomplete="new-password" placeholder="Type the passphrase again" style="width:100%;box-sizing:border-box;margin-top:6px;padding:10px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--text);font:inherit">
    <div class="inline" style="margin-top:8px"><button class="btn primary" data-syon>Connect & sync</button></div><div class="sub" id="syRes" role="alert"></div>`;
  const conf = (X().META.syncConflicts || []).slice().reverse();
  return `<div class="sub" style="margin-bottom:6px">✓ Sync is automatic: every change, when you open HUNTER and when you're back online. Your encrypted backup file also carries this setup, so after a reinstall or on a new phone just restore the backup.</div>
    <div class="sub">Connected to <b>${esc2(cfg.a)}</b> · ${state.busy ? "syncing…" : state.error ? '<span style="color:var(--bad)">' + esc2(state.error) + "</span>" : state.last ? "last sync " + new Date(state.last).toLocaleString() : "not synced yet"}</div>
    <div class="sub">Key protected by ${cfg.kw.startsWith("ks:") ? "Android Keystore" : "this browser only (no Keystore here)"}.</div>
    <div class="inline" style="margin-top:8px"><button class="btn primary" data-xsync>Sync now</button><button class="btn" data-syoff>Disconnect this phone</button><button class="btn danger" data-sywipe>Delete Drive copy</button></div>
    ${conf.length ? `<div class="xp-h">Conflict log <small>${conf.length}</small></div><div class="sub">When the same expense was changed on two phones, the newest edit was kept. The other version is saved here.</div>
      ${conf.slice(0, 10).map((c, i) => `<div style="padding:6px 0;border-bottom:1px solid var(--line);font-size:13.5px">${new Date(c.at).toLocaleString()} · ${esc2(c.kind)} · this phone had: ${c.local.amount ? "₹" + (c.local.amount / 100) : ""} ${esc2(c.local.description || "")}
        <button class="chipb" data-syrestore="${conf.length - 1 - i}">Use this version</button></div>`).join("")}` : ""}`;
}
function bindPanel(box){
  const q = s => box.querySelector(s);
  const on = q("[data-syon]");
  if (on) on.onclick = async () => {
    const res = q("#syRes"), code = q("#syCode").value.trim(), p1 = q("#syPass").value, p2 = q("#syPass2").value;
    let c; try { c = JSON.parse(atob(code.replace(/^HUNTER-SYNC:/, "").replace(/-/g, "+").replace(/_/g, "/"))); } catch { res.textContent = "That doesn't look like a HUNTER-SYNC code."; return; }
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(c.u || "") || !c.k) { res.textContent = "That code is incomplete. Copy it again from the sync page."; return; }
    if (p1.length < 10) { res.textContent = "Use a passphrase of at least 10 characters."; return; }
    if (p1 !== p2) { res.textContent = "The two passphrases don't match."; return; }
    on.disabled = true; res.textContent = "Securing the key…";
    try {
      const raw = await deriveRaw(p1, c.k);
      let kw = "raw:" + b64e(raw);
      if (NATIVE_OK()) { try { kw = "ks:" + await hp("keyWrap", { data: b64e(raw) }); } catch (e) { console.warn("keystore", e); } }
      cfg = { u: c.u, k: c.k, a: c.a || "Google Drive", kw, cursor: 0, last: 0 }; aes = null; LS.set(CFG_KEY, cfg);
      res.textContent = "Connected. Syncing…"; await now(true); refresh();
    } catch (e) { res.textContent = "Couldn't connect: " + e.message; on.disabled = false; }
  };
  const off = q("[data-syoff]");
  if (off) off.onclick = () => { if (!confirm("Stop syncing on this phone? Your expenses stay on the phone and in Drive.")) return; cfg = null; aes = null; localStorage.removeItem(CFG_KEY); refresh(); };
  const wipe = q("[data-sywipe]");
  if (wipe) wipe.onclick = async () => {
    if (!confirm("Delete the synced copy from your Google Drive? Expenses on this phone are kept. Other phones will stop receiving updates until they sync again.")) return;
    try { await call({ op: "wipe" }); cfg.cursor = 0; LS.set(CFG_KEY, cfg); for (const [store] of Object.values(KINDS)) for (const r of await X().getAll(store)) await X().put(store, Object.assign(r, { sync_status: "pending" })); toast("Drive copy deleted"); refresh(); }
    catch (e) { toast("Couldn't delete: " + e.message); }
  };
  box.querySelectorAll("[data-syrestore]").forEach(b => b.onclick = async () => {
    const c = (X().META.syncConflicts || [])[+b.dataset.syrestore]; if (!c) return;
    const [store, idk] = KINDS[c.kind]; const cur = await X().getOne(store, c.id) || {};
    const rec = Object.assign({}, cur, c.local, { updated_at: Date.now(), version: Math.max(cur.version || 0, c.local.version || 0) + 1, sync_status: "pending" });
    if (cur.blob) rec.blob = cur.blob;
    await X().put(store, rec); await X().reload(); toast("Restored that version"); soon(); refresh();
  });
}

/* ---------- carry sync settings inside the encrypted backup, so a reinstall / new phone syncs without asking again ---------- */
async function portable(){
  if (!cfg || !cfg.kw) return null;
  const raw = cfg.kw.startsWith("ks:") ? await hp("keyUnwrap", { data: cfg.kw.slice(3) }) : cfg.kw.slice(4);
  return { u: cfg.u, k: cfg.k, a: cfg.a, raw };
}
async function adopt(p){
  if (!p || !p.u || !p.k || !p.raw || (cfg && cfg.kw)) return false;          // never replaces a phone's own working setup
  let kw = "raw:" + p.raw;
  if (NATIVE_OK()) { try { kw = "ks:" + await hp("keyWrap", { data: p.raw }); } catch (e) { console.warn("keystore", e); } }
  cfg = { u: p.u, k: p.k, a: p.a, kw, cursor: 0, last: 0 }; aes = null; LS.set(CFG_KEY, cfg);
  soon(); return true;
}

window.HunterSync = { state: () => ({ configured: !!(cfg && cfg.kw), error: state.error, last: state.last, busy: state.busy }), now, soon, panel, bindPanel, portable, adopt };
window.addEventListener("online", () => soon());
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") soon(); });
setTimeout(() => soon(), 4000);
})();
