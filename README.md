<p align="center">
  <img src="docs/brand/logo-512.png" width="120" alt="MyIDM logo" />
</p>

<h1 align="center">MyIDM — Free Internet Download Manager for Windows</h1>

<p align="center">
  <b>100% free</b> · no ads · no account · no trial · v1.0.0 · Created by <b><a href="https://mohamed-eldeeb.web.app">Mohamed Abdelaziz</a></b>
</p>

**MyIDM** is a fast, **completely free** download manager for Windows. It downloads files with multiple connections, pauses and resumes them (even after a restart), queues downloads, limits speed, integrates with Chrome/Edge — and downloads **videos, whole YouTube playlists and music from YouTube, Facebook, Instagram, TikTok, X, Vimeo** and many other sites, as **video or MP3 audio**.

---

## Why MyIDM? (benefits)

| What you get | Details |
|---|---|
| 🎬 **Download YouTube videos** | Paste a YouTube link and pick the quality: **4K / 1440p / 1080p / 720p / 480p / 360p / 144p** (video + audio merged automatically to MP4 with FFmpeg). |
| 📚 **Download YouTube playlists** | Paste a playlist link (or a watch link that contains `list=`), pick one quality and MyIDM queues **every video** in the playlist, neatly saved in its own folder (`Playlist name [id]`). |
| 📘 **Download Facebook videos** | Public Facebook videos, Reels and `fb.watch` links work the same way — paste the link, choose the quality, download. |
| 🎵 **Save video or music as MP3** | Choose **Audio only — MP3** to extract the sound of a YouTube/Facebook video or download a SoundCloud track as MP3. |
| 🌐 **More than 20 media sites** | YouTube, Facebook, Instagram, TikTok, X (Twitter), Vimeo, Dailymotion, Twitch, SoundCloud, Reddit, Pinterest, LinkedIn, Snapchat, Rumble, Streamable, VK, OK.ru, Bandcamp… plus **any direct download link** on the web. |
| ⚡ **Faster downloads** | Every direct link is downloaded with **8 parallel connections** (1–16 in Settings) and segments split dynamically while downloading. |
| ⏸ **Pause, resume, retry** | Paused downloads continue where they stopped — even after closing and reopening MyIDM. |
| 🧹 **Clean download folder** | While a file is downloading, temporary data is kept in a **hidden `.myidm-tmp` folder** inside the download folder and deleted automatically when the file finishes. You only see the finished file, never a pile of part files. |
| 📋 **Queue & speed limit** | Choose how many files download at once (default 3) and cap the total speed so browsing stays smooth. |
| 🔔 **Notifications** | A Windows notification appears when a download **starts** and when it **completes** (both can be turned off in Settings). Clicking a notification brings MyIDM to the front. |
| 🌍 **English & Arabic** | Switch between **English** and **العربية** (Arabic, right-to-left layout) instantly in **Settings → About → Language**. The app, tray menu and browser extension follow your choice. |
| 🪟 **Compact window** | A 20% smaller default window (1008×656, resizable down to 860×540) so the app fits comfortably on smaller laptop screens. |
| 🧩 **Browser integration (Chrome / Edge)** | Take over browser downloads, add **"Download with MyIDM"** to the right-click menu, and pick video quality for media on pages. |
| 📥 **Tray + start with Windows** | Closing the window hides MyIDM to the system tray and keeps downloading; optionally start quietly with Windows. |
| 🔗 **Clipboard monitor** | Copy a download link and MyIDM offers to download it. |
| 💸 **Free — really free** | No payment, no ads, no account, no premium tier, no watermarks. Free for personal use. |

---

## Screenshots

![MyIDM main window](docs/screenshot-main.png)

*The MyIDM main window: multi-connection downloads with live progress, speed, pause/resume, completed and failed items.*

![MyIDM YouTube video download with quality picker](docs/screenshot-media.png)

*Paste a YouTube, Facebook or other media link and choose the quality: best 4K/1080p video + audio, or audio-only MP3.*

![MyIDM YouTube playlist download](docs/screenshot-playlist.png)

*Paste a YouTube playlist link: MyIDM shows the playlist and its videos, you pick one quality, and every video is queued into its own playlist folder.*

![MyIDM in Arabic (right-to-left layout)](docs/screenshot-ar.png)

*The Arabic interface (Settings → About → Language → العربية): the whole app switches instantly to a right-to-left layout.*

---

## Download & install (step by step)

You do **not** need to install Node.js, yt-dlp or any developer tools to use MyIDM. Just download one file from the **Releases** page and run it. MyIDM is **free**.

### Step 1 — Download

1. Open the **Releases** page: **https://github.com/mohamedmzd0/MDownload-Manager/releases/latest** (or click **Releases** in the right sidebar of the repository page).
2. Under the latest release (**MyIDM v1.0.0**), open **Assets**.
3. Download **one** of these files:

   | File | Size | What is it? |
   |---|---|---|
   | **`MyIDM-Setup-1.0.0.exe`** | ~122.6 MB | **Recommended.** The installer. Creates a Desktop shortcut and a Start-menu entry, and can be uninstalled normally. |
   | **`MyIDM-1.0.0-portable.exe`** | ~113.3 MB | No installation. A single file you can put on a USB stick or in any folder. |

   > Do **not** download "Source code (zip)" / "Source code (tar.gz)" — those are for developers. For the application, pick one of the two `.exe` files above.

### Step 2 — Run the file

Double-click the downloaded file.

> **Windows may show "Windows protected your PC"** (SmartScreen). This happens because MyIDM is a free app that is not signed with a paid Microsoft certificate — not because it contains a virus. Click **More info** → **Run anyway**.
>
> If your browser says the file "isn't commonly downloaded", open the Downloads list in your browser and choose **Keep** / **Keep anyway**.

### Step 3 — Install (Setup file)

1. Follow the wizard: choose the folder where MyIDM should be installed (the default is fine — installing for your user only does not need administrator rights), then click **Install**.
2. When it finishes, MyIDM opens and you get a **Desktop shortcut** and a **Start-menu shortcut** named **MyIDM**.
3. To remove it later: **Windows Settings → Apps → Installed apps → MyIDM → Uninstall**.

### Or use the portable file (no installation)

1. Put **`MyIDM-1.0.0-portable.exe`** in any folder you like (for example `D:\MyIDM\` or a USB drive). Keep it in a folder you can write to.
2. Double-click it. The first start takes a few extra seconds while it unpacks.
3. Everything MyIDM creates — your download list, settings and the browser-extension folder — is stored in a folder called **`MyIDM-Data`** right next to the `.exe`, so you can move the exe together with that folder.

### Requirements

- **Windows 10 or Windows 11, 64-bit.**
- An internet connection (for downloading things, and for YouTube/Facebook media).
- **FFmpeg — optional but recommended.** Needed to merge 1080p/4K YouTube video + audio and to convert audio to MP3. If FFmpeg is already installed on your PC, MyIDM finds it automatically; otherwise set the path in **Settings → Media → FFmpeg**. To install FFmpeg, open Command Prompt or PowerShell and run `winget install Gyan.FFmpeg`.
- **Node.js or Deno — optional.** Not required for normal downloads; if present, yt-dlp can offer more YouTube formats. yt-dlp itself **is bundled** inside MyIDM — nothing to install.

---

## Optional: browser extension (Chrome / Edge)

The extension is optional. It lets MyIDM take over browser downloads, adds **"Download with MyIDM"** to the right-click menu, and shows a quality picker for videos on pages.

1. Start **MyIDM**.
2. In MyIDM open **Settings → Browser Integration**. The **Extension folder** is shown there:
   - Installed version: `C:\Users\<you>\AppData\Roaming\MyIDM\extension`
   - Portable version: `MyIDM-Data\extension` next to the portable `.exe`
3. Click **Open folder** to open it (keep this window open, or copy the path).
4. In Chrome go to `chrome://extensions` — in Edge go to `edge://extensions`.
5. Turn on **Developer mode** (top-right corner).
6. Click **Load unpacked** and select that **extension** folder (the folder that contains `manifest.json`).
7. Click the puzzle-piece icon in the browser toolbar and **pin "MyIDM Integration"**.
8. Back in MyIDM **Settings → Browser Integration**, click **Test connection** — it should say **✓ Connected**.

Keep MyIDM running in the background so the extension can hand downloads over. When MyIDM is closed, the browser simply downloads normally.

The extension follows the language chosen in MyIDM: its popup, right-click menus and extension notifications appear in English or Arabic (right-to-left) automatically. After changing the language in Settings, just reopen the popup.

---

## How to use MyIDM

- **Add a download:** click **New Download**, paste a link and press Download. Direct file links download with 8 parallel connections.
- **YouTube / Facebook / etc.:** paste the page link in **New Download** — MyIDM shows the title, thumbnail, duration and a quality list (Best, 4K, 1440p, 1080p, 720p, …, **Audio only — MP3**) with estimated sizes. Pick one and click Download.
- **YouTube playlists:** paste the playlist link (for example `https://www.youtube.com/playlist?list=…`, or a video link that includes `&list=…`). MyIDM shows the playlist title, a preview of the videos and a quality list; click **Download all**. Every video is added as its own row in the download list (so you can pause, resume or remove videos individually) and saved into a folder named after the playlist (`How Search Works [PL…]`) inside your download folder. Up to 200 videos per playlist are listed, and adding the same playlist again does not duplicate videos that are already in the list.
- **Copy a link:** when you copy a download link, MyIDM shows a small "Link copied → Download" message; click **Download** to add it.
- **Notifications:** Windows notifications tell you when a download actually begins and when it finishes. They fire once per download when it starts (not again when you pause/resume) and can be switched off independently in **Settings**. Downloads that resume automatically when MyIDM starts do not notify. Clicking a notification brings the MyIDM window to the front.
- **Language (English / العربية):** open **Settings → About → Language** and choose **English** or **العربية**. The interface, the right-to-left layout, the tray menu, notifications and the browser extension switch immediately, and your choice is saved for next time.
- **Closing the window keeps downloading.** By default the **X** button hides MyIDM to the system tray (near the clock) and downloads continue. Click the tray icon to reopen it, or right-click it → **Exit** to stop MyIDM completely. You can change this in **Settings → Minimize to system tray on close**.
- **Start automatically with Windows:** turn on **Settings → Start MyIDM with Windows**. MyIDM then starts quietly in the system tray when you sign in.
- **Pause / resume / retry:** every download row has pause/resume/retry, open-file, show-in-folder and remove buttons. Paused downloads continue from where they stopped, even after closing and reopening MyIDM.
- **Speed limit:** **Settings → Speed limit (KB/s)** caps the total speed of all downloads (0 = unlimited).
- **Queue:** **Settings → Simultaneous downloads** sets how many files download at once (default 3).
- **Clean download folder:** in-progress data (`.part` files for direct downloads, fragments and `.part` files for media) is stored in `<your download folder>\.myidm-tmp`, a **hidden** folder that Explorer does not show by default. When the download finishes, the finished file is moved into the download folder and the temp folder is removed. If you pause a download, its partial data stays hidden there until you resume or remove it.

### Troubleshooting

| Problem | Solution |
|---|---|
| "Windows protected your PC" when opening the exe | Click **More info → Run anyway** (the app is unsigned). |
| Extension says "not connected" | Make sure MyIDM is running, then click **Test connection** in Settings. If you changed the port, restart MyIDM. In `chrome://extensions` press **Reload** on MyIDM Integration. |
| YouTube says "Sign in to confirm you're not a bot" (or private/age-restricted video fails) | **Settings → Media → Use browser cookies for YouTube / Facebook** → choose the browser where you are signed in to YouTube. Close that browser completely before downloading. |
| 1080p / 4K / MP3 options are missing or quality is limited | FFmpeg was not found. Install it (`winget install Gyan.FFmpeg`) or set **Settings → Media → FFmpeg** to `ffmpeg.exe`. |
| YouTube shows fewer formats | Install Node.js (or Deno) so yt-dlp can use a JavaScript runtime; it is detected automatically. |
| Nothing seems to happen when I start the portable exe | The first start extracts the app (a few seconds). If it still doesn't open, move the exe to a folder you can write to (not `C:\Program Files`) — portable keeps its `MyIDM-Data` folder next to the exe. |
| I see a `.myidm-tmp` folder in my download folder | That is MyIDM's hidden workspace for files that are still downloading (paused or active). Explorer hides it by default — you only see it if "Show hidden items" is turned on. It is removed automatically once no download is using it. |
| Where are my settings stored? | Installed: `%APPDATA%\MyIDM`. Portable: `MyIDM-Data` next to the exe. |

---

## For developers

### Project layout

```
main.js                  Electron main process: window, tray, startup, IPC, notifications, shutdown
preload.js               contextBridge API exposed to the renderer as window.myidm
renderer/                Vanilla HTML/CSS/JS UI (dashboard, settings, modals, toasts)
src/engine/
  DownloadEngine.js      Task registry, queue/scheduler, ticks (speed/ETA), settings, persistence, playlist expansion
  HttpDownload.js        Segmented multi-connection HTTP/HTTPS downloader with pause/resume
  http.js                Probe, redirects, Range parsing, filename & hidden-temp helpers
  SpeedLimiter.js        Shared leaky-bucket pacing limiter
  media.js               Media host/playlist detection, tool resolution, yt-dlp args, format options
  MediaTask.js           yt-dlp task lifecycle, progress parsing, pause/resume/cancel
src/server/apiServer.js  Localhost REST API for the browser extension
extension/               Chrome/Edge Manifest V3 extension (unpacked)
bin/yt-dlp.exe           Bundled yt-dlp (2026.12.12)
assets/                  Generated app icons (icon.ico, icon.png)
scripts/                 Tests (engine, media, e2e), visual smoke test + UI scripts, icon scripts, afterPack hook
docs/                    PROJECT.md, STATUS.md, screenshots, brand/ (logo artwork + icon master)
```

### Run from source

Requirements: Windows 10/11 x64, Node.js 20+ (developed on v26), FFmpeg on `PATH` (optional but recommended). `yt-dlp.exe` is bundled in `bin/`.

```powershell
# PowerShell may block npm.ps1; run npm through cmd:
cmd /c "npm install"                                        # if node_modules is missing
node node_modules/electron/install.js                       # if the Electron binary was not downloaded
cmd /c "npm start"                                          # launches MyIDM
```

### Icons / logo

The app icon, tray icon and browser-extension icons are all generated from `docs/brand/logo-512.png` (a 512×512 transparent-corner master made from the original artwork `docs/brand/logo-source.jpg`):

```powershell
# only when the artwork changes — needs Electron to decode the JPEG:
node_modules\electron\dist\electron.exe scripts\prepare-logo.js   # logo-source.jpg -> logo-512.png
# regenerate assets/icon.png, assets/icon.ico and extension/icons/icon{16,32,48,128}.png:
node scripts\make-icon.js                                         # or: cmd /c "npm run icon"
```

The titlebar and empty-state logos in the UI load `assets/icon.png` directly.

### Tests

```powershell
cmd /c "npm run test:engine"     # HTTP engine: 10 tests
cmd /c "npm run test:media"      # yt-dlp media pipeline: 5 tests, incl. YouTube playlist info + expansion (needs internet)
cmd /c "npm run test:e2e"        # real app + localhost API: CORS, direct download, YouTube 144p + FFmpeg merge, playlist, notifications (needs internet)
cmd /c "npm run smoke:ui"        # visual smoke test: starts the app + a local server, saves a screenshot
```

Visual smoke-test screenshots can drive the UI with a script too, e.g.:
`node scripts/smoke-ui.js out.png scripts/smoke-js/media-modal.js` (scripts in `scripts/smoke-js/`: `add-modal.js`, `settings.js`, `settings-toggles.js`, `media-modal.js`, `media-modal-playlist.js`, `language-ar.js`, `tools.js`, `launch-toggle.js`, `empty-state.js`).

`node scripts/smoke-ui.js docs/screenshot-ar.png scripts/smoke-js/language-ar.js` switches the app to Arabic, checks the RTL layout and translated labels, and captures the Arabic settings screenshot.

Engine tests cover: multi-connection download + integrity, pause/resume, restart persistence/resume, redirect + non-Range servers, 404/queue concurrency, speed limit, **resume after the `.part` file was deleted or truncated**, **auto-creating / validating the save folder**, **concurrent downloads with the same file name**, and **partial files stored in the hidden `.myidm-tmp` folder (Windows hidden attribute, cleaned up after completion, legacy root `.part` files migrated on resume)**.

### Build the executables

```powershell
cmd /c "npm run dist"            # builds dist/MyIDM-1.0.0-portable.exe and dist/MyIDM-Setup-1.0.0.exe
```

Requires internet on the first build (electron-builder downloads NSIS/7zip resources). The build embeds `bin/yt-dlp.exe` and the unpacked extension under `resources/` next to `app.asar`.

Size optimizations applied in `package.json` / `scripts/after-pack.js`:

- `electronLanguages: ["en-US"]` — ships only the English Electron locale (saves ~48 MB unpacked, ~7 MB compressed).
- `compression: "maximum"` — tighter 7-zip/NSIS compression.
- The extension is shipped once, via `extraResources` (not duplicated in `app.asar`).
- `afterPack` removes GPU components the app never loads (`dxcompiler.dll` ~25 MB, `vk_swiftshader.dll`, `vulkan-1.dll`); ANGLE's D3D11 renderer and all core Electron files are kept.

Result: portable exe **127.7 → 113.3 MB**, installer **138.4 → 122.6 MB** (unpacked 380 → 302.1 MB).

### Publish a release on GitHub (maintainer)

1. Push the project to GitHub (`.gitignore` already excludes `node_modules/` and `dist/`; the remote is `https://github.com/mohamedmzd0/MDownload-Manager.git` on branch `main`):
   ```powershell
   git add .
   git commit -m "MyIDM 1.0.0 - notifications, playlists, Arabic/English, smaller window"
   git push origin main
   ```
2. On the repository page open **Releases → Draft a new release**.
3. Choose tag **`v1.0.0`** (create it), title **MyIDM v1.0.0**.
4. Drag and drop these files from `dist/` into the release (under "Attach binaries"):
   - `MyIDM-Setup-1.0.0.exe`
   - `MyIDM-1.0.0-portable.exe`
5. Add a short description (you can paste the **Why MyIDM?** list above) and click **Publish release**.
6. Share this link with your friends: **https://github.com/mohamedmzd0/MDownload-Manager/releases/latest**

> Anyone who downloads the `.exe` can verify it is the file you built by comparing its SHA-256 hash (run `Get-FileHash .\MyIDM-Setup-1.0.0.exe` in PowerShell) with the hash you paste into the release notes.

### Local API (used by the browser extension)

The app serves a loopback-only HTTP API on `127.0.0.1:51234` (auto-scans 51234–51245 if the port is busy; CORS allows only browser-extension origins): `GET /ping`, `GET /list`, `POST /media/info`, `POST /download`, `POST /pause`, `POST /resume`. See [docs/PROJECT.md](docs/PROJECT.md) for full details.

### More documentation

- [docs/PROJECT.md](docs/PROJECT.md) — architecture, components, data flows, API reference, build & packaging, limitations
- [docs/STATUS.md](docs/STATUS.md) — what is done, what is verified, and what is still remaining

---

## Settings at a glance

| Setting | Default | Notes |
|---|---|---|
| Download folder | `%USERPROFILE%\Downloads\MyIDM` | per-download override in the Add dialog; missing folders are created automatically |
| Simultaneous downloads | 3 | 1–10; extra downloads wait in the queue |
| Connections per download | 8 | 1–16 parallel segments; used for new downloads |
| Speed limit | 0 (unlimited) | KB/s, shared across all downloads |
| Browser API port | 51234 | applied after restart; auto-increments if busy |
| Media cookies browser | Off | Chrome/Edge/Firefox/Brave/Opera/Vivaldi, for private/age-restricted videos |
| FFmpeg path | auto-detect | PATH, `where ffmpeg`, or WinGet Links |
| Start downloads automatically | on | when off, new downloads are added as paused |
| Monitor clipboard for links | on | offers to download copied links |
| Notify when a download starts | on | Windows notification when a download begins (once per download; not on resume) |
| Notify when a download completes | on | Windows notification |
| Minimize to system tray on close | on | closing the window keeps downloads running; exit from the tray |
| Start MyIDM with Windows | off | starts quietly in the tray at sign-in (Windows startup entry) |
| Language | English | English or العربية (Arabic, right-to-left); applies immediately to the app, tray menu, notifications and extension |

State (settings + task list) is stored in `state.json`:

- **Installed version:** `%APPDATA%\MyIDM\state.json`
- **Portable version:** `MyIDM-Data\state.json` next to the portable exe (falls back to `%APPDATA%\MyIDM` if that folder is not writable)
- `MYIDM_STATE_DIR` overrides the state folder (used by the tests; it also isolates the whole Electron profile during test runs).
