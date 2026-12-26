# MyIDM — Project Status

_Last updated: 2026-12-26. Status: **feature-complete, reviewed, size-optimized and built** — code, tests, docs and both Windows executables are done. Manual checks that remain are listed at the end._

## Done

### 1. Project setup
- [x] `package.json` with scripts (`start`, `test:engine`, `test:media`, `test:e2e`, `smoke:ui`, `icon`, `pack`, `dist`) and electron-builder config (portable + NSIS, x64, icons, extraResources for `bin/` and `extension/`, `afterPack` hook, size options).
- [x] Electron 45.8.2 and electron-builder 26.18.0 installed; Electron binary present.
- [x] `bin/yt-dlp.exe` 2026.12.12 bundled (~23 MB).
- [x] FFmpeg auto-detected on the dev machine (WinGet build 9.0.2 via PATH / WinGet Links).
- [x] `.gitignore` (`node_modules/`, `dist/`, logs, temp files).

### 2. Review round — 5 real issues found and fixed, plus a credit

| # | Issue found | Fix | Verified by |
|---|---|---|---|
| 1 | Closing the window quit the app and downloads stopped: `minimizeToTray` defaulted to `false`, there was no "Start with Windows" option, and no `--hidden` startup mode. | `minimizeToTray` now defaults to **true** (v1 state files migrated once to the new default; explicit `false` saved afterwards is kept). New **Start MyIDM with Windows** toggle (`launchAtLogin`): registers `HKCU\…\Run\com.myidm.app = "<exe>" --hidden` (portable entry points at `MyIDM-1.0.0-portable.exe` itself); `--hidden` starts the window hidden in the tray while the API and downloads still run. First hide-to-tray shows a one-time "MyIDM is still running" notification. Tray Exit quits and saves active tasks for auto-resume. | Registry checked ON → entry present, OFF → removed (portable exe). Inner exe launched with `--hidden`: `startHidden=true`, `visible=false`. Portable stub forwards args (electron-builder `portable.nsi` `StdUtils.GetAllParameters` → `ExecWait … $R0`). UI screenshot shows the toggle. |
| 2 | Resuming after the `.part` file was deleted or truncated kept the saved segment progress and produced a pre-sized file full of zero bytes (silent corruption). | `HttpDownload._run` compares the actual `.part` size with `_maxWritten()` (highest offset any segment claims to have written). If the file is missing or shorter, the segment list is dropped, the file is truncated to 0 and the download restarts cleanly. | Engine test 7: pause → delete `.part` → resume → SHA-256 matches; pause → truncate `.part` to 1 KB → resume → SHA-256 matches. |
| 3 | `DownloadEngine.addUrl` silently ignored a `dir` that did not exist and saved to the default folder instead. | `_resolveDir()` creates the requested folder (`mkdir -p`), rejects an existing file at that path, and throws `Cannot save to "<dir>": <reason>` instead of falling back. | Engine test 8: nested non-existent folder is created and receives the file; file-as-folder throws. |
| 4 | Two downloads started together that resolve to the same file name (e.g. `duplicate.bin` from different URLs) both picked the same target before either `.part` existed, racing on one `.part` → corrupted/missing data. | `DownloadEngine` keeps a set of reserved target paths (`ctx.isReserved / reservePath / releasePath`); `uniquePath(dir, name, isTaken)` skips reserved names; `HttpDownload` reserves its name right after probing, `_finalize` also skips reserved/`.part` names and releases on completion, `remove()` releases too, and restored unfinished tasks are reserved on load. | Engine test 9: two concurrent 2 MB downloads both named `duplicate.bin` → `duplicate.bin` + `duplicate (1).bin`, both hashes intact and distinct, no leftover `.part`. |
| 5 | The "portable" exe was not really portable: it stored state, extension and cache in `%APPDATA%\MyIDM`. | When `PORTABLE_EXECUTABLE_DIR` is set, `userData` is moved to `<exe folder>\MyIDM-Data` (created on demand; falls back to `%APPDATA%\MyIDM` if read-only) before the single-instance lock. The bundled extension is synced to `MyIDM-Data\extension`. | Portable smoke run: `dist\MyIDM-Data` created with `state.json` (version 2), `extension\` (10 files) and Chromium cache. Settings → About shows `…\MyIDM-Data`. |
| + | Credit requested by the user. | "Created by **Mohamed Abdelaziz**" added to the sidebar footer (visible on the home screen), the empty-state view, and the Settings → About card. | Screenshots of populated list, empty state and Settings. |

Also fixed while testing: E2E/smoke runs (`MYIDM_STATE_DIR`) now move the whole Electron `userData` to the temp folder, so they work even while the user's installed MyIDM is running (previously cache/lock collided and the test API never came up).

### 3. Size reduction

| Change | Unpacked saving | Notes |
|---|---|---|
| `electronLanguages: ["en-US"]` | ~47.5 MB (55 → 1 locale file) | `locales/` was 48.8 MB; only English UI strings are used by the app. |
| `compression: "maximum"` | — | 7-zip/NSIS compress more aggressively. |
| Extension removed from `files` (kept in `extraResources`) | duplicated ~40 KB | Shipped once under `resources/extension`. |
| `afterPack` hook removes `dxcompiler.dll` (24.6 MB), `vk_swiftshader.dll` (5.2 MB), `vulkan-1.dll` (0.9 MB), `vk_swiftshader_icd.json` | ~30.7 MB | Only used for WebGPU / software-Vulkan WebGL fallback, neither used by the plain DOM/CSS UI. `d3dcompiler_47.dll`, `libEGL.dll`, `libGLESv2.dll`, `LICENSES.chromium.html`, `resources.pak`, `icudtl.dat`, `ffmpeg.dll` and core Electron files are kept. |

| Artifact | Before | After | Saved |
|---|---|---|---|
| `dist/MyIDM-1.0.0-portable.exe` | 127.7 MB | **112.92 MB** | 14.8 MB (−11.6%) |
| `dist/MyIDM-Setup-1.0.0.exe` | 138.4 MB | **121.99 MB** | 16.4 MB (−11.9%) |
| `dist/win-unpacked/` | ~380 MB | **301.65 MB** | ~80 MB |

Remaining size is mostly Electron/Chromium itself (`MyIDM.exe` 239 MB unpacked, `resources.pak` 12.6 MB, `icudtl.dat` 10.3 MB, `bin/yt-dlp.exe` 22.6 MB).

### 4. Documentation
- [x] `README.md` rewritten for public GitHub distribution: step-by-step **Download & install** from the Releases page (Setup vs portable table, SmartScreen "More info → Run anyway", browser "Keep anyway"), requirements, browser-extension setup (with both extension-folder paths), how to use MyIDM (tray behaviour, start with Windows), troubleshooting table, developer sections (tests, build, size optimizations, **how to publish a GitHub release**, local API), settings table.
- [x] `docs/PROJECT.md` updated: data-folder resolution, `--hidden` / launch-at-login, tray defaults + migration, `addUrl` folder validation, reservations, `.part` integrity check, scripts table (tests 7–9, `after-pack.js`, new smoke scripts), build options and before/after sizes, limitations.
- [x] `docs/STATUS.md` (this file) updated.

### 5. Download engine (`src/engine/`)
- [x] `http.js` — probe, redirects, Range/Content-Range parsing, Content-Disposition filenames, sanitization, `uniquePath(dir, fileName, isTaken?)`.
- [x] `SpeedLimiter.js` — shared leaky-bucket limiter.
- [x] `HttpDownload.js` — segmented multi-connection download, dynamic cooperative splitting, pause/resume, restart-safe `.part` files with size/progress consistency check, retries, non-range fallback, finalize rename with reservation-aware collision handling, persistence. Failed rows show the URL's file name instead of "Analyzing…".
- [x] `media.js` — media host list, tool resolution, yt-dlp args, metadata/options builder, error cleanup, process-tree kill, per-resolution size estimates (video-only + best M4A at the selected height, progressive fallback).
- [x] `MediaTask.js` — yt-dlp task lifecycle, multi-phase progress parsing, pause/resume/cancel, output discovery, persistence.
- [x] `DownloadEngine.js` — queue/scheduler, EMA speed + ETA ticks, settings + v2 migration, reserved-path set, `_resolveDir`, debounced atomic `state.json`, auto-resume on next launch, graceful shutdown.

### 6. Automated tests
- [x] `scripts/test-engine.js` — **9/9 passing**: multi-connection + integrity, pause/resume, restart persistence/resume, redirect + non-range server, 404/queue concurrency/retry, speed limit, **deleted/truncated `.part` resume (test 7)**, **save-folder creation/validation (test 8)**, **concurrent same-name downloads (test 9)**. Re-run after the v2 migration change: all pass.
- [x] `scripts/test-media.js` — **3/3 passing**: media info + options, real yt-dlp download, persistence restore. Re-run after fixes: all pass.
- [x] `scripts/e2e-api.js` — **19/19 checks passing** against the real Electron app: `/ping` on a custom port; CORS preflight from a `chrome-extension://` origin returns 204 and echoes the origin; `https://evil.example` → 403; missing URL → 400; direct download via `POST /download` (2,848,208 bytes); completed URL can be downloaded again as a new task while an active URL is deduplicated; YouTube `/media/info` (Big Buck Bunny 4K, 10 quality options); YouTube **144p download + FFmpeg merge** (33.8 MB MP4, FFprobe: video 256×144 + audio, duration 634.6 s vs. 635 s metadata); `/pause` + `/resume` round-trip (11.4 MB, completed). Re-run after fixes (with the installed app running): all pass.
- [x] Migration check (ad-hoc): v1 state with `minimizeToTray: false` loads as `true`; saving an explicit `false` afterwards writes version 2 and stays `false`.

### 7. Electron shell
- [x] `main.js` — portable data folder, `--hidden` start, single-instance lock, dark frameless window, IPC handlers, tray, launch-at-login helper, clipboard URL monitor, 400 ms snapshot push, completion notifications, tray-hide hint, clean shutdown.
- [x] Smoke-test hooks: `MYIDM_SMOKE`, `MYIDM_SMOKE_OUT`, `MYIDM_SMOKE_DELAY`, `MYIDM_SMOKE_SETTLE`, `MYIDM_STATE_DIR`, `MYIDM_SMOKE_JS`; smoke log includes window visibility (`smoke window state: visible=… startHidden=…`).
- [x] Packaged-mode extension persistence: bundled extension synced from `resources/extension` to `<userData>\extension` (content-compared copy) — installed `%APPDATA%\MyIDM\extension`, portable `MyIDM-Data\extension`.
- [x] `preload.js` — `window.myidm` contextBridge API.

### 8. UI (`renderer/`)
- [x] `index.html`, `style.css`, `app.js` — dark dashboard: sidebar with live counts and credit, titlebar speed pill, live rows patched in place, search, pause/resume all, clear completed, add-URL modal with advanced options, media quality picker, confirm modal, settings page (5 toggles incl. Start MyIDM with Windows), toasts, clipboard prompt, empty states.
- [x] Visual smoke tests (real Electron app + screenshots reviewed): empty state with credit, populated list (completed / paused / active 8/8 connections / failed 404) with sidebar credit, Add modal + advanced options, Settings (tools detection), Settings toggles (all five visible, `Start MyIDM with Windows` present), Media modal with live YouTube thumbnail + distinct per-quality sizes, portable Settings with `MyIDM-Data` data folder.

### 9. Browser integration
- [x] `src/server/apiServer.js` — loopback API (`/ping`, `/list`, `/media/info`, `/download` incl. `forceMedia`, `/pause`, `/resume`), restricted CORS, port auto-scan 51234–51245, 2 MB body cap. Verified by E2E tests.
- [x] `extension/` MV3: `manifest.json`, `api.js`, `background.js`, `popup.html` / `popup.css` / `popup.js`.

### 10. Build & packaging (final build)
- [x] `cmd /c "npm run dist"` succeeds with the size options and `afterPack` hook: `dist/MyIDM-1.0.0-portable.exe` (**112.92 MB**), `dist/MyIDM-Setup-1.0.0.exe` (**121.99 MB**), `dist/win-unpacked/` (301.65 MB).
- [x] `dist/win-unpacked/`: `locales/en-US.pak` only; DLLs = `d3dcompiler_47.dll`, `electron_wer.dll`, `ffmpeg.dll`; `resources/` = `app.asar` (0.27 MB, no extension inside), `bin/yt-dlp.exe`, `extension/`, `app-update.yml`, `elevate.exe`.
- [x] **Final portable exe smoke-tested** (no `MYIDM_STATE_DIR`, so real portable mode): exit 0; `dist\MyIDM-Data\state.json` (version 2, `minimizeToTray: true`, `launchAtLogin: false`, `notifyOnComplete: true`), `dist\MyIDM-Data\extension` with 10 files; screenshot: Settings shows `Bundled • 2026.12.12` yt-dlp, FFmpeg found, Node.js runtime, API on 51235 (51234 was held by the installed MyIDM the user was running), About → Data folder `…\dist\MyIDM-Data`, credit visible. (`dist\MyIDM-Data` was deleted afterwards so the release exe starts clean.)
- [x] Packaged `win-unpacked\MyIDM.exe` (trimmed DLLs) smoke-tested with `--hidden`: `visible=false startHidden=true`, no GPU errors on stderr, API up, UI renders.
- [x] Start-with-Windows toggle on the portable exe: registry before/after checked (ON adds `com.myidm.app = "…\dist\MyIDM-1.0.0-portable.exe" --hidden`, OFF removes it; no leftover entry).
- [x] Local API server test in the final portable build: port 51235 chosen automatically while the installed app used 51234.

## Not verified / optional improvements

| Item | Detail | Impact |
|---|---|---|
| New NSIS installer not executed | `MyIDM-Setup-1.0.0.exe` built successfully, but not run/installed in this round (the user had installed an earlier build). Standard electron-builder NSIS behaviour expected (choosable folder, Desktop + Start-menu shortcuts, per-user, uninstall entry). | Low |
| Real Chrome/Edge load of the extension | Extension code is syntax-checked and the API contract is verified end-to-end, but "Load unpacked" + a real browser download takeover were not exercised in a browser profile here. | Medium (manual check recommended) |
| Facebook download | Host detection + yt-dlp pipeline are generic and YouTube 144p was verified end-to-end; a public Facebook video download was not run. Facebook may require cookies/login depending on the video. | Low–Medium |
| Start with Windows via the installed Setup | Registry behaviour was verified with the portable exe (same code path, `process.execPath` instead of `PORTABLE_EXECUTABLE_FILE`). | Low |
| `--hidden` through the portable stub | Inner exe verified directly (`startHidden=true`, `visible=false`); argument forwarding by the portable stub confirmed from electron-builder's `portable.nsi` template, not observed in the stub itself. | Low |
| Trimmed GPU DLLs on other hardware | Verified on this machine only (no stderr errors, UI renders, API/downloads work). Machines without D3D11 fall back to Chromium's CPU rasterizer. | Low |
| `bin/deno.exe` not bundled | On a PC without Node.js, YouTube may expose fewer formats. FFmpeg is expected on the user's system (auto-detected). Both are optional and documented in README. | Optional |
| No code signing | Executables are unsigned → SmartScreen warning on other machines (README explains "More info → Run anyway"). | Optional |
| Portable data folder on read-only media | `MyIDM-Data` next to the exe needs write access; otherwise the app falls back to `%APPDATA%\MyIDM`. README tells users to keep the exe in a writable folder. | Low |

## How to verify

```powershell
cmd /c "npm run test:engine"                  # All 9 engine tests passed.
cmd /c "npm run test:media"                   # All media tests passed. (internet required)
cmd /c "npm run test:e2e"                     # All E2E checks passed. (internet required, ~1 min)
cmd /c "npm run smoke:ui"                     # populated-list screenshot (temp state, port 51333)
node scripts/smoke-ui.js out.png scripts/smoke-js/settings-toggles.js   # settings toggles + credit
cmd /c "npm run dist"                         # rebuild both executables into dist/
```

Portable smoke test used (no `MYIDM_STATE_DIR`, so the real `dist\MyIDM-Data` folder is exercised — delete it afterwards):

```powershell
$env:MYIDM_SMOKE='1'; $env:MYIDM_SMOKE_OUT="$env:TEMP\opencode\myidm-portable.png"
$env:MYIDM_SMOKE_DELAY='5500'; $env:MYIDM_SMOKE_JS=(Resolve-Path scripts\smoke-js\tools.js).Path
Start-Process -FilePath (Resolve-Path dist\MyIDM-1.0.0-portable.exe).Path -Wait
```

## Quick context for whoever continues

- Working folder: `C:\Users\Mohamed\Desktop\MyIDm`. Git is initialized on branch `main` with remote `origin = https://github.com/mohamedmzd0/MDownload-Manager.git` (first commit `2473a59`). The review-fix / size / docs changes from this round are **uncommitted**; `dist/` and `node_modules/` are ignored. Release uploads: `dist/MyIDM-Setup-1.0.0.exe` and `dist/MyIDM-1.0.0-portable.exe`.
- Run npm only via `cmd /c "npm ..."` in PowerShell.
- Kill stray test `electron.exe` processes before smoke/E2E (ports 51333/51334). The user may have the installed MyIDM running (`%LOCALAPPDATA%\Programs\MyIDM\MyIDM.exe`, API on 51234) — tests now isolate their Electron profile via `MYIDM_STATE_DIR`, so do not kill the installed app; the portable build simply picks the next free API port.
- Electron 45 prints a harmless deprecation warning about deprecated `console-message` arguments in smoke mode.
- Test artifacts are written to `%TEMP%`; seeded smoke-test state never touches real user downloads.
- After changing anything in `src/`, `renderer/`, `extension/` or `main.js`, rebuild with `cmd /c "npm run dist"` so `dist/` matches the source.
- For GitHub release uploads use `dist/MyIDM-Setup-1.0.0.exe` and `dist/MyIDM-1.0.0-portable.exe` (README has the step-by-step).
