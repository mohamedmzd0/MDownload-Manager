# MyIDM — Internet Download Manager for Windows

A desktop download manager built with Electron: multi-connection HTTP/HTTPS downloads, pause & resume, a queue with concurrency limits, a global speed cap, Chrome/Edge browser integration, and YouTube / Facebook / other media downloads via bundled `yt-dlp` + FFmpeg.

> **Documentation**
> - [docs/PROJECT.md](docs/PROJECT.md) — architecture, components, data flows, API reference, build & packaging, limitations
> - [docs/STATUS.md](docs/STATUS.md) — what is done, what is verified, and what is still remaining

## Ready-to-run builds

| File | Size | Notes |
|---|---|---|
| `dist/MyIDM-1.0.0-portable.exe` | 127.7 MB | Single-file portable app. Verified: launches, bundled yt-dlp/FFmpeg detected, API on 51234, extension copied to `%APPDATA%\MyIDM\extension`. |
| `dist/MyIDM-Setup-1.0.0.exe` | 138.4 MB | NSIS installer (choosable install folder, desktop + Start-menu shortcuts). Built, not executed by automated tests. |
| `dist/win-unpacked/MyIDM.exe` | — | Unpacked build produced by electron-builder. |

The executables are unsigned, so Windows SmartScreen may show a warning on first launch.

## Quick start (from source)

Requirements: Windows 10/11 x64, Node.js 20+ (developed on v26), FFmpeg on `PATH` (optional but recommended — needed for merging video+audio and MP3 extraction). `yt-dlp.exe` is already bundled in `bin/`.

```powershell
# PowerShell may block npm.ps1; run npm through cmd:
cmd /c "npm install"                                        # if node_modules is missing
node node_modules/electron/install.js                       # if the Electron binary was not downloaded
cmd /c "npm start"                                          # launches MyIDM
```

## Tests

```powershell
cmd /c "npm run test:engine"     # HTTP engine: 6 tests
cmd /c "npm run test:media"      # yt-dlp media pipeline: 3 tests (needs internet)
cmd /c "npm run test:e2e"        # real app + localhost API: CORS, direct download, YouTube 144p + FFmpeg merge (needs internet)
cmd /c "npm run smoke:ui"        # visual smoke test: starts the app + a local server, saves a screenshot
```

Visual smoke-test screenshots can drive the UI with a script too, e.g.:
`node scripts/smoke-ui.js out.png scripts/smoke-js/media-modal.js` (scripts in `scripts/smoke-js/`: `add-modal.js`, `settings.js`, `media-modal.js`, `tools.js`).

## Build the executable

```powershell
cmd /c "npm run dist"            # builds dist/MyIDM-1.0.0-portable.exe and dist/MyIDM-Setup-1.0.0.exe
```

Requires internet on first build (electron-builder downloads NSIS/7zip resources). The build embeds `bin/yt-dlp.exe` and the unpacked extension next to `app.asar` under `resources/`.

## Browser extension (Chrome / Edge)

The unpacked Manifest V3 extension lives in [`extension/`](extension/). Installed/portable builds copy it on startup to `%APPDATA%\MyIDM\extension` (a stable folder — the portable temp directory is wiped on exit). Install it once:

1. Start MyIDM and open **Settings → Browser Integration** → **Open folder** to reveal the extension folder (from source: the repo's `extension/` folder).
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select that `extension` folder.
4. Pin **MyIDM Integration** to the toolbar.

What it does:
- Takes over browser downloads and hands them to MyIDM (only if MyIDM is running; otherwise the browser keeps the download).
- Adds **"Download with MyIDM"** to the right-click menu for links, images, video, audio and pages.
- Detects videos on pages: known media sites (YouTube, Facebook, Instagram, TikTok, X, Vimeo, …) get a quality picker in the popup; other pages show sniffed HLS/DASH/MP4/audio streams.
- Talks to MyIDM through a local HTTP API on `127.0.0.1:51234` (auto-scans ports 51234–51245, loopback only).

## Project layout

```
main.js                  Electron main process: window, tray, clipboard monitor, IPC, notifications, shutdown
preload.js               contextBridge API exposed to the renderer as window.myidm
renderer/                Vanilla HTML/CSS/JS UI (dashboard, settings, modals, toasts)
src/engine/
  DownloadEngine.js      Task registry, queue/scheduler, ticks (speed/ETA), settings, persistence
  HttpDownload.js        Segmented multi-connection HTTP/HTTPS downloader with pause/resume
  http.js                Probe, redirects, Range parsing, filename & Content-Disposition helpers
  SpeedLimiter.js        Shared leaky-bucket pacing limiter
  media.js               Media host detection, tool resolution, yt-dlp args, format options
  MediaTask.js           yt-dlp task lifecycle, progress parsing, pause/resume/cancel
src/server/apiServer.js  Localhost REST API for the browser extension
extension/               Chrome/Edge Manifest V3 extension (unpacked)
bin/yt-dlp.exe           Bundled yt-dlp (2026.12.12)
assets/                  App icon (icon.ico, icon.png)
scripts/                 Tests (engine, media, e2e), visual smoke test + UI scripts, icon generator
docs/                    PROJECT.md (how it works), STATUS.md (what is done / remaining)
dist/                    Build output (portable exe, NSIS installer, win-unpacked)
```

## Settings at a glance

| Setting | Default | Notes |
|---|---|---|
| Download folder | `%USERPROFILE%\Downloads\MyIDM` | per-download override in the Add dialog |
| Simultaneous downloads | 3 | 1–10; extra downloads wait in the queue |
| Connections per download | 8 | 1–16 parallel segments; used for new downloads |
| Speed limit | 0 (unlimited) | KB/s, shared across all downloads |
| Browser API port | 51234 | applied after restart; auto-increments if busy |
| Media cookies browser | Off | Chrome/Edge/Firefox/Brave/Opera/Vivaldi, for private/age-restricted videos |
| FFmpeg path | auto-detect | PATH, `where ffmpeg`, or WinGet Links |
| Auto-start, clipboard watch, notifications, minimize to tray | on, on, on, off | toggles on the Settings page |

State (settings + task list) is stored in `state.json` inside Electron's `userData` folder (`%APPDATA%\MyIDM`), overridable with the `MYIDM_STATE_DIR` environment variable for testing.
