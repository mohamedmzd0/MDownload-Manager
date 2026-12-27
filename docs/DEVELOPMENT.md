# MyIDM — Developer guide

[← Back to README](../README.md)

## Project layout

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

## Run from source

Requirements: Windows 10/11 x64, Node.js 20+ (developed on v26), FFmpeg on `PATH` (optional but recommended). `yt-dlp.exe` is bundled in `bin/`.

```powershell
# PowerShell may block npm.ps1; run npm through cmd:
cmd /c "npm install"                                        # if node_modules is missing
node node_modules/electron/install.js                       # if the Electron binary was not downloaded
cmd /c "npm start"                                          # launches MyIDM
```

## Icons / logo

The app icon, tray icon and browser-extension icons are all generated from `docs/brand/logo-512.png` (a 512×512 transparent-corner master made from the original artwork `docs/brand/logo-source.jpg`):

```powershell
# only when the artwork changes — needs Electron to decode the JPEG:
node_modules\electron\dist\electron.exe scripts\prepare-logo.js   # logo-source.jpg -> logo-512.png
# regenerate assets/icon.png, assets/icon.ico and extension/icons/icon{16,32,48,128}.png:
node scripts\make-icon.js                                         # or: cmd /c "npm run icon"
```

The titlebar and empty-state logos in the UI load `assets/icon.png` directly.

## Tests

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

## Build the executables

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

## Publish a release on GitHub (maintainer)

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
5. Add a short description (you can paste the **Features** list from the README) and click **Publish release**.
6. Share this link with your friends: **https://github.com/mohamedmzd0/MDownload-Manager/releases/latest**

> Anyone who downloads the `.exe` can verify it is the file you built by comparing its SHA-256 hash (run `Get-FileHash .\MyIDM-Setup-1.0.0.exe` in PowerShell) with the hash you paste into the release notes.

## Local API (used by the browser extension)

The app serves a loopback-only HTTP API on `127.0.0.1:51234` (auto-scans 51234–51245 if the port is busy; CORS allows only browser-extension origins): `GET /ping`, `GET /list`, `POST /media/info`, `POST /download`, `POST /pause`, `POST /resume`. See [PROJECT.md](PROJECT.md) for full details.

## More documentation

- [PROJECT.md](PROJECT.md) — architecture, components, data flows, API reference, build & packaging, limitations
- [STATUS.md](STATUS.md) — what is done, what is verified, and what is still remaining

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
