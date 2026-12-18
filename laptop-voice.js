"use strict";
/* ======================================================================
   laptop-voice.js  —  phone → laptop control over Tailscale  (TEST)

   Lets you run the laptop by voice or text from the HUNTER app:
       "laptop open excel"      "on the laptop type hello"
       "pc volume up"           "computer take a screenshot"

   It sends the command to the laptop command server (laptop_server.py,
   from the hunter-assistant repo) over your Tailscale URL, and speaks the
   laptop's reply. The laptop runs it. Nothing runs on the phone itself.

   One-time setup, say or type in chat:
       set laptop url https://your-laptop.tailxxxx.ts.net
       set laptop token <the same secret you put in config.yaml>
   ====================================================================== */
(function () {
  if (!S.laptopcmd) S.laptopcmd = { url: "", token: "" };

  const TRIGGER = /^(on (the |my )?)?(laptop|pc|computer|desktop)\b[:,]?\s*/i;

  function saveCfg() { LS.set("hunter.settings", S); }

  async function relay(cmd, voice) {
    const base = (S.laptopcmd.url || "").replace(/\/+$/, "");
    if (!base) {
      const m = "Set the laptop link first — say: set laptop url https://your-laptop.tailxxxx.ts.net";
      chat.push({ role: "note", content: "💻 " + m, t: Date.now() }); saveChat(); renderChat();
      if (voice) await speak(m);
      return;
    }
    chat.push({ role: "user", content: cmd, t: Date.now() });
    chat.push({ role: "note", content: "💻 Sending to the laptop…", t: Date.now() });
    saveChat(); renderChat();
    try {
      const ctrl = new AbortController();
      const kill = setTimeout(() => ctrl.abort(), 15000);
      const r = await fetch(base + "/command", {
        method: "POST", signal: ctrl.signal,
        headers: { "Content-Type": "application/json", "X-Hunter-Token": S.laptopcmd.token || "" },
        body: JSON.stringify({ text: cmd })
      });
      clearTimeout(kill);
      if (!r.ok) throw new Error("laptop said " + r.status);
      const j = await r.json();
      const reply = j.reply || "Done.";
      chat.push({ role: "note", content: "💻 <i>Laptop</i><br>" + reply, t: Date.now() });
      saveChat(); renderChat();
      if (voice) await speak(reply);
    } catch (e) {
      const msg = /abort/i.test(e.message)
        ? "The laptop didn't answer. Is it on, with the command server and Tailscale running?"
        : "Couldn't reach the laptop: " + e.message;
      chat.push({ role: "note", content: "⚠️ " + msg, t: Date.now() });
      saveChat(); renderChat();
      if (voice) await speak(msg);
    }
  }

  const prev = window.hunterIntercept;
  window.hunterIntercept = async (text, voice) => {
    const t = (text || "").trim();
    let m;

    // setup commands
    if ((m = t.match(/^set laptop url\s+(\S+)/i))) {
      S.laptopcmd.url = m[1]; saveCfg();
      chat.push({ role: "note", content: "💻 Laptop link saved.", t: Date.now() }); saveChat(); renderChat();
      if (voice) await speak("Laptop link saved.");
      return true;
    }
    if ((m = t.match(/^set laptop token\s+(\S+)/i))) {
      S.laptopcmd.token = m[1]; saveCfg();
      chat.push({ role: "note", content: "💻 Laptop token saved.", t: Date.now() }); saveChat(); renderChat();
      if (voice) await speak("Laptop token saved.");
      return true;
    }

    // laptop-targeted command
    if (TRIGGER.test(t)) {
      const cmd = t.replace(TRIGGER, "").trim();
      if (!cmd) { if (voice) await speak("What should the laptop do?"); return true; }
      await relay(cmd, voice);
      return true;
    }

    // not ours — pass down the chain
    return prev ? prev(text, voice) : false;
  };
})();
