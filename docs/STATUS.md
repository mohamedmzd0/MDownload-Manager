# MyIDM — Project Status

_Last updated: 2026-12-26. Status: **feature-complete and built** — code, tests, documentation and both Windows executables are done. Only optional polish and manual checks remain (see the end of this file)._

## Done

### 1. Project setup
- [x] `package.json` with scripts (`start`, `test:engine`, `test:media`, `test:e2e`, `smoke:ui`, `icon`, `pack`, `dist`) and electron-builder config (portable + NSIS, x64, icons, extraResources for `bin/` and `extension/`).
- [x] Electron 45.8.2 and electron-builder 26.18.0 installed; Electron binary present.
- [x] `bin/yt-dlp.exe` 2026.12.12 bundled (~23 MB).
- [x] FFmpeg auto-detected on the dev machine (WinGet build 9.0.2 via PATH / WinGet Links).
- [x] `.gitignore` (`node_modules/`, `dist/`, logs, temp files).

### 2. Download engine (`src/engine/`)
- [x] `http.js` — probe, redirects, Range/Content-Range parsing, Content-Disposition filenames, sanitization, unique paths.
- [x] `SpeedLimiter.js` — shared leaky-bucket limiter.
- [x] `HttpDownload.js` — segmented multi-connection download, dynamic cooperative splitting, pause/resume, restart-safe `.part` files, retries, non-range fallback, finalize rename, persistence. Failed rows now show the URL's file name instead of "Analyzing…".
- [x] `media.js` — media host list, tool resolution, yt-dlp args, metadata/options builder, error cleanup, process-tree kill, improved per-quality size estimates (video-only + audio at the selected resolution, falling back to progressive).
- [x] `MediaTask.js` — yt-dlp task lifecycle, multi-phase progress parsing, pause/resume/cancel, output discovery, persistence.
- [x] `DownloadEngine.js` — queue/scheduler, EMA speed + ETA ticks, settings, debounced atomic `state.json`, auto-resume on next launch, graceful shutdown.

### 3. Automated tests
- [x] `scripts/test-engine.js` — **6/6 passing**: multi-connection + integrity, pause/resume, restart persistence/resume, redirect + non-range server, 404/queue concurrency/retry, speed limit.
- [x] `scripts/test-media.js` — **3/3 passing**: media info + options, real yt-dlp download, persistence restore.
- [x] `scripts/e2e-api.js` — **19/19 checks passing** against the real Electron app:
  - API `/ping` on a custom port; CORS preflight from a `chrome-extension://` origin returns 204 and echoes the origin; requests from `https://evil.example` return 403; missing URL returns 400.
  - Direct download via `POST /download` (`download.samplelib.com/mp4/sample-5s.mp4`, 2,848,208 bytes, byte-exact size).
  - A completed URL can be downloaded again as a new task; the same URL while active is deduplicated (`existing: true`).
  - YouTube `/media/info` (Big Buck Bunny 4K, 10 quality options).
  - YouTube **144p download + FFmpeg merge** via `/download {forceMedia:true}`: completed, 33.8 MB MP4, FFprobe reports `video 256x144 + audio`, duration 634.6 s vs. 635 s metadata.
  - `/pause` + `/resume` round-trip on a second direct download (11.4 MB, completed).
- [x] Re-ran engine + media suites after the final `media.js` size-estimate tweak: all pass.

### 4. Electron shell
- [x] `main.js` — single instance, dark frameless window, IPC handlers, tray, clipboard URL monitor, 400 ms snapshot push, completion notifications, clean shutdown.
- [x] Smoke-test hooks: `MYIDM_SMOKE`, `MYIDM_SMOKE_OUT`, `MYIDM_SMOKE_DELAY`, `MYIDM_SMOKE_SETTLE`, `MYIDM_STATE_DIR`, **`MYIDM_SMOKE_JS`** (runs a renderer script before capture).
- [x] Packaged-mode extension persistence: on startup the bundled extension is synced from `resources/extension` to `%APPDATA%\MyIDM\extension` (content-compared copy), so the portable exe does not point the user at a temp folder that disappears on exit.
- [x] `preload.js` — `window.myidm` contextBridge API.

### 5. UI (`renderer/`)
- [x] `index.html`, `style.css`, `app.js` — dark dashboard: sidebar views with live counts, titlebar total-speed pill, live rows patched in place (speed, ETA, progress, connection count, media phase), search, pause/resume all, clear completed, add-URL modal with advanced options, media quality picker, custom confirm modal, settings page, toasts, clipboard "Link copied → Download" toast, empty states.
- [x] Visual smoke tests (real Electron app + screenshots reviewed):
  - Empty state (initial run).
  - Populated list: completed rows (green, open/folder/remove), paused row (50%, gray bar, resume), active download (8/8 connections), failed 404 row (red error with retry, now named `missing.zip`), sidebar counts, total-speed card.
  - Add-URL modal with advanced options (save as, connections, referer, cookie).
  - Settings page with live speed (7.51 MB/s), API status, extension folder + steps, toggles, Media and About cards.
  - Media modal with live YouTube metadata, **thumbnail loaded**, title/channel/duration, and distinct size estimates per quality (Best ≈ 698 MB, 1440p ≈ 340 MB, 1080p ≈ 298 MB, 720p ≈ 182 MB, 480p ≈ 60 MB, 360p ≈ 48.3 MB, 240p ≈ 38.7 MB, 144p ≈ 33.7 MB, MP3 ≈ 29.3 MB).

### 6. Browser integration
- [x] `src/server/apiServer.js` — loopback API (`/ping`, `/list`, `/media/info`, `/download` incl. `forceMedia`, `/pause`, `/resume`), restricted CORS, port auto-scan 51234–51245, 2 MB body cap. Verified by E2E tests.
- [x] `extension/` MV3: `manifest.json`, `api.js`, `background.js` (takeover only when MyIDM responds, context menus, per-tab sniffing, badge, notifications), `popup.html` / `popup.css` / `popup.js` (status, quality picker, sniffed-media list, intercept toggle; success message simplified).
- [x] All extension scripts syntax-checked (`node --check`).

### 7. Build & packaging
- [x] `cmd /c "npm run dist"` succeeds: `dist/MyIDM-1.0.0-portable.exe` (127.7 MB), `dist/MyIDM-Setup-1.0.0.exe` (138.4 MB), `dist/win-unpacked/`.
- [x] `dist/win-unpacked/resources/` verified: `app.asar`, `bin/yt-dlp.exe`, `extension/` (all files + icons).
- [x] **Packaged portable exe launched in smoke mode** and verified via screenshot + `%APPDATA%\MyIDM\extension`:
  - API listening on `http://127.0.0.1:51234`
  - Settings → yt-dlp: **Bundled • 2026.12.12**; FFmpeg: Found; JS runtime: Node.js (system)
  - Extension folder is the persistent `%APPDATA%\MyIDM\extension` and contains all 10 extension files
  - Data folder `%APPDATA%\MyIDM`, version 1.0.0, default download folder `%USERPROFILE%\Downloads\MyIDM`.

### 8. Documentation
- [x] `README.md`, `docs/PROJECT.md`, `docs/STATUS.md`.
- [x] Icons: `assets/icon.png` (512), `assets/icon.ico` (7 sizes), `extension/icons/icon{16,32,48,128}.png` (generated by `scripts/make-icon.js`, visually verified).

## Not verified / optional improvements

| Item | Detail | Impact |
|---|---|---|
| NSIS installer not executed | `MyIDM-Setup-1.0.0.exe` built successfully, but not run/installed in tests (would modify the system; UAC prompt). Standard electron-builder NSIS behaviour expected. | Low |
| Real Chrome/Edge load of the extension | Extension code is syntax-checked and the API contract is verified end-to-end, but "Load unpacked" + a real browser download takeover were not exercised in a browser profile here. | Medium (manual check recommended) |
| Facebook download | Host detection + yt-dlp pipeline are generic and YouTube 144p was verified end-to-end; a public Facebook video download was not run. Facebook may require cookies/login depending on the video. | Low–Medium |
| `bin/deno.exe` not bundled | On a PC without Node.js, YouTube may expose fewer formats (JS runtime needed for some). The installer does not bundle Node; FFmpeg is also expected on the user's system (auto-detected). | Optional |
| No code signing | Executables are unsigned → SmartScreen warning on other machines. | Optional |
| Portable startup time | Portable exe extracts Electron to temp on each launch (a few seconds before the window appears). | Expected |

## How to verify

```powershell
cmd /c "npm run test:engine"                  # All 6 engine tests passed.
cmd /c "npm run test:media"                   # All media tests passed. (internet required)
cmd /c "npm run test:e2e"                     # All E2E checks passed. (internet required, ~1 min)
cmd /c "npm run smoke:ui"                     # populated-list screenshot (temp state, port 51333)
node scripts/smoke-ui.js out.png scripts/smoke-js/media-modal.js   # media picker screenshot
cmd /c "npm run dist"                         # rebuild both executables into dist/
```

Packaged smoke test used:

```powershell
$env:MYIDM_SMOKE='1'; $env:MYIDM_STATE_DIR="$env:TEMP\myidm-packaged-smoke-state"
$env:MYIDM_SMOKE_OUT="$env:TEMP\opencode\myidm-packaged.png"
$env:MYIDM_SMOKE_JS=(Resolve-Path scripts\smoke-js\tools.js).Path
Start-Process -FilePath (Resolve-Path dist\MyIDM-1.0.0-portable.exe).Path -Wait
```

## Quick context for whoever continues

- Working folder: `C:\Users\Mohamed\Desktop\MyIDm` (not a git repository; no commits).
- Run npm only via `cmd /c "npm ..."` in PowerShell.
- Kill stray `electron.exe` processes before smoke tests (single-instance lock, fixed test ports 51333/51334).
- Electron 45 prints a harmless deprecation warning about deprecated `console-message` arguments in smoke mode.
- Test artifacts are written to `%TEMP%`; seeded smoke-test state never touches real user downloads.
- After changing anything in `src/`, `renderer/`, `extension/` or `main.js`, rebuild with `npm run dist` so `dist/` matches the source.
