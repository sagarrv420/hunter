# HUNTER Mobile — Step 1 setup (all free)

What you get: an Android app with **Chat + Voice + Dashboard** and a **hybrid brain**:
- **Laptop brain**: Ollama (qwen3:4b) on your laptop, reached through Tailscale. Private and unlimited, but only works while the laptop is on.
- **Cloud brain**: Groq, then Gemini, then OpenRouter free tiers. Works anywhere with internet.
- **Auto mode** tries the laptop first and moves to the cloud if the laptop is off.

Your AnythingLLM HUNTER workspace is not touched.

---

## A. Put the app online (GitHub Pages, free) — 10 min
1. Create a free account at github.com.
2. **New repository**, name it `hunter`, set it to **Public**, then **Create**.
3. **Add file → Upload files**: drag in all 7 files (index.html, manifest.json, sw.js, icon-192.png, icon-512.png, icon-maskable-512.png, README.md), then **Commit**.
4. Open the repo's **Settings → Pages**. Under Source pick **Deploy from a branch**, choose **main** and **/(root)**, then **Save**.
5. After 1–2 minutes the app is live at `https://<your-username>.github.io/hunter/`.

> Your API keys are **never** in these files. You type them into the app and they stay only on your phone.

## B. Install on Android — 1 min
1. Open that link in **Chrome** on the phone.
2. Open the ⋮ menu and tap **Add to Home screen → Install**.
3. HUNTER now has its own icon and opens full-screen like a normal app.

## C. Free cloud brains (add at least one) — 5 min
| Provider | Get key | Paste into app |
|---|---|---|
| **Groq** (fastest) | console.groq.com/keys | Settings → Groq |
| **Gemini** | aistudio.google.com/apikey | Settings → Gemini |
| **OpenRouter** | openrouter.ai/keys | Settings → OpenRouter, then tap **Fetch models** and pick one ending in `:free` |

After pasting each key, tap **Test**. If a model name has changed, tap **Fetch models** and choose a current one.
Note: on Gemini's free tier, Google may use your prompts. Use Groq or the laptop for private things.

## D. Connect the laptop brain (Windows) — 10 min
1. **Let Ollama accept requests from the app.** Open PowerShell and run:
   ```powershell
   setx OLLAMA_HOST "0.0.0.0"
   setx OLLAMA_ORIGINS "*"
   ```
   Then **quit Ollama from the system tray and open it again**.
   If Windows Firewall asks, allow it on **Private networks only**.
2. **Turn on HTTPS in Tailscale** (one time): open login.tailscale.com, go to **DNS**, and make sure **MagicDNS** and **HTTPS Certificates** are enabled.
3. **Share Ollama on your tailnet over HTTPS**. In PowerShell run:
   ```powershell
   tailscale serve --bg 11434
   ```
   It prints an address like `https://your-laptop.tailxxxx.ts.net`.
4. In the app go to **Settings → Laptop · Ollama**, paste that address, set Model to `qwen3:4b`, and tap **Test**.
5. Keep the **Tailscale app connected on the phone**. The dot in the top-right corner turns green when the laptop is online.

Later, to tighten security, change `OLLAMA_ORIGINS` from `*` to `https://<your-username>.github.io`.

## E. Using it
- **Chat tab**: type, or tap 🎤 to dictate. Every reply shows which brain answered and how long it took.
- **Voice tab**: tap the robot, speak, and HUNTER answers out loud. Pick English, Hindi, Telugu or Kannada as the language you'll speak. Turn on **Conversation mode** for back-and-forth talk.
- **Dashboard tab**: shows whether the laptop is online, replies today, fallbacks, the status and last error for each provider, and the last 7 days of use.
- **Settings tab**: change the brain mode, set the auto order, add keys, and export or import settings. The exported file contains your keys, so keep it private.

## Updating the app later
Upload the changed files to the same GitHub repo. The phone picks up the new version the next time HUNTER opens with internet.

## Troubleshooting
| Problem | Fix |
|---|---|
| Laptop test says "Failed to fetch" | Check that the laptop is awake, Tailscale is on for both devices, Ollama was restarted after `setx`, and `tailscale serve status` shows port 11434 |
| Mic does nothing | Use Chrome, allow microphone permission, and make sure you opened the https:// link |
| Voice sounds robotic or wrong in Telugu/Kannada | Your phone may not have that TTS voice. Go to Android Settings → Text-to-speech → Google → install voice data |
| `429` error on a provider | You've hit that provider's free limit for now. Auto mode moves to the next one |

## v0.3 — Tools tab
- **Image Studio**: create images & logos (free, Pollinations), edit photos (filters, crop for Reels/Posts, rotate, text, AI trending captions + hashtags), grab and auto-pick the best shots from your own videos.
- **Work tools**: chat modes for Excel VBA macros, Power BI DAX and Power Query; one-click data prep for Excel/CSV (runs on the phone) with a cleaned file + column profile.
- **Tasks**: "remind me to … tomorrow 6pm" in chat or voice; phone notifications via the free ntfy app.
- **Memory & Notes**: "remember …" facts HUNTER uses in every chat; notes with search; "save note" under any reply.
- **Attachments**: 📎 in chat for camera/gallery photos (needs Gemini), PDF, Excel/CSV and text files.
