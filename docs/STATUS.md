# MyIDM — Project Status

_Last updated: 2026-12-27. Status: **feature-complete, reviewed, polished and built** — code, tests, docs, new logo, README with screenshots, and both Windows executables are done. Manual checks that remain are listed at the end._

## Done

### 1. Public-release polish round (this round)

#### 1.1 New logo & icon pipeline
- [x] The user's new artwork (purple 3D folder, lime-green lightning bolt + check mark, off-white background) recovered from the attached image and saved as `docs/brand/logo-source.jpg` (1254×1254 JPEG).
- [x] `scripts/prepare-logo.js` (new, run once with the Electron binary because Node has no JPEG decoder): decodes the artwork, detects the background colour (rgb 253,253,251) and artwork bounds (742×713), crops a square at 86% fill, area-resamples to 512×512, applies a rounded-corner transparent mask (radius 112, margin 8) → `docs/brand/logo-512.png` (244,929 bytes). The off-white background stays inside the rounded tile so flood-fill cannot leak into the logo's white separator strip.
- [x] `scripts/make-icon.js` rewritten as a dependency-free generator that reads the master PNG (PNG decode + premultiplied area resample + PNG-in-ICO writer; old SDF blue icon removed) → `assets/icon.png` (512, 244,929 B, SHA-256 `502DCD896A21…`), `assets/icon.ico` (16/24/32/48/64/128/256, 135,968 B, SHA-256 `5073C7918BF8…`), `extension/icons/icon{16,32,48,128}.png` (859 / 2,698 / 5,426 / 29,012 B). Visual check confirmed the icons match the uploaded artwork with clean rounded corners.
- [x] Renderer branding replaced: `renderer/index.html` titlebar logo (`<img src="../assets/icon.png">` 28 px, was inline blue→cyan SVG) and empty-state icon (72 px, was cloud icon); `renderer/style.css` `.brand-logo img` (purple drop-shadow) and `.empty-icon` styling. CSP already allowed self images.
- [x] Verified in running app: dev smoke screenshot + real portable exe (`logoLoaded: true`, `brandLoaded: true`; titlebar and empty state show the new logo). README header uses `docs/brand/logo-512.png`.

#### 1.2 Hidden temp workspace — clean download folder
- [x] Problem: large splits left `.part` files visible in the download folder (HTTP) and yt-dlp wrote fragments/`.part`/merge files next to the output.
- [x] `src/engine/http.js`: `TMP_DIR_NAME = '.myidm-tmp'`, `tmpDirFor(dir)`, `partPathFor(dir, fileName)`, `hideOnWindows(p)` (`attrib +h`, once per process, best-effort), `ensureTmpDir(dir)`, `cleanupTmpDir(dir)` (removes the folder only when empty). `uniquePath` now checks the hidden-temp `.part` too.
- [x] `src/engine/HttpDownload.js`: `.part` lives at `<dir>\.myidm-tmp\<fileName>.part`; legacy v1.0.0 tasks with `<dir>\<file>.part` saved in `state.json` keep that path as `_legacyPartPath` and move it into `.myidm-tmp` on the next start (or discard it if a new-layout `.part` exists); `_finalize`, `remove(deleteFile)` and error paths clean the empty temp folder; `uniquePath` / finalize collision checks skip hidden-temp `.part` files.
- [x] `src/engine/media.js`: `mediaTmpDirFor(dir, taskId)` → `<dir>\.myidm-tmp\<task id>`; `buildDownloadArgs` now passes `--paths home:<dir>`, `--paths temp:<dir>\.myidm-tmp\<task id>` and a **relative** `-o <base>.%(ext)s`. Verified with the bundled yt-dlp: while downloading, `temp\sample-5s.mp4.part` exists and `home` is empty; at the end the finished file is in `home` and `temp` is empty.
- [x] `src/engine/MediaTask.js`: creates/hides `.myidm-tmp` before spawning, `_tmpDir()`, `_cleanupTmp(force)` (always on success and `remove()`, empty-only on error/pause — partial data stays hidden for `--continue` resume), `finally` cleanup; `Destination` / `Merger` / `ExtractAudio` paths inside `.myidm-tmp` are ignored so `filePath` keeps pointing at the final output.
- [x] Result: the download folder root only shows finished files. While something is downloading or paused, the hidden `.myidm-tmp` folder exists (Explorer hides it by default; `attrib` shows `H`) and it is removed automatically once empty. README explains this in "How to use" and the troubleshooting table.

#### 1.3 README & screenshots
- [x] `README.md` fully rewritten for a non-technical audience: centered logo + title, **"100% free — no ads, no account, no trial"** line, **Why MyIDM? (benefits)** table (YouTube videos with 4K/1080p/… quality picker, Facebook videos/Reels/`fb.watch`, video or **MP3** audio, 20+ media sites, 8 parallel connections, pause/resume across restarts, **clean download folder**, queue + speed limit, Chrome/Edge extension, tray + start with Windows, clipboard monitor, free), **Screenshots** section, step-by-step **Download & install** from the GitHub Releases page (`https://github.com/mohamedmzd0/MDownload-Manager/releases/latest`; Setup vs portable table; SmartScreen "More info → Run anyway"; browser "Keep anyway"; installer steps; portable `MyIDM-Data`), requirements (FFmpeg optional, Node/Deno optional, yt-dlp bundled), browser-extension setup, how to use (incl. `.myidm-tmp`), troubleshooting table (incl. `.myidm-tmp` row), developer sections (layout, run from source, icons workflow, tests, build + size optimizations, publish a release, local API), settings table and state locations.
- [x] `docs/screenshot-main.png` — populated main window (new logo in titlebar, credit in sidebar). `docs/screenshot-media.png` — YouTube media modal with thumbnail and 10 quality options (Best / 4K → 144p / Audio only — MP3); `scripts/smoke-js/media-modal.js` rewrites the smoke-temp save folder to `Downloads\MyIDM` for the screenshot only.
- [x] `scripts/smoke-js/empty-state.js` (new) — switches to the empty Media view, reports `emptyVisible`, `title`, `logoLoaded`, `brandLoaded`, `brandSrc` (used for the logo visual check).

#### 1.4 Tests this round (all passing)
- [x] `scripts/test-engine.js` — **10/10**. New Test 10: paused `.part` is inside `<dir>\.myidm-tmp`, the download folder root only contains `.myidm-tmp`, the folder has the Windows hidden (`H`) attribute (`attrib`), resume completes with matching SHA-256, the empty temp folder is removed and only `test-file.bin` remains; a simulated legacy v1.0.0 state (`partPath` = `<dir>\test-file.bin.part`) migrates the `.part` into `.myidm-tmp` on resume, completes with matching hash, leaves no root `.part` and removes the temp folder.
- [x] `scripts/test-media.js` — **3/3**. Added assertions: `--paths home:<dir>` and `--paths temp:<dir>\.myidm-tmp\<task id>` passed to yt-dlp, relative `-o demo.%(ext)s`, finished file directly in the download folder, no leftover partial files, hidden temp folder removed after completion.
- [x] `scripts/e2e-api.js` — **all 21 checks pass**. Added: download folder contains only finished files (no `.myidm-tmp`, `.part`, `.ytdl`, `.tmp`, `.temp` leftovers; finished HTTP and YouTube files in the root).
- [x] Syntax check (`node --check`) clean on all changed JS: `http.js`, `HttpDownload.js`, `media.js`, `MediaTask.js`, `make-icon.js`, `prepare-logo.js`, `test-engine.js`, `test-media.js`, `e2e-api.js`, `smoke-js/media-modal.js`, `smoke-js/empty-state.js`, `renderer/app.js`.

#### 1.5 Build & verification (current)
| Artifact | Size | SHA-256 | Status |
|---|---|---|---|
| `dist/MyIDM-1.0.0-portable.exe` | **113.31 MB** (118,817,230 bytes) | `5719639C6BF9B4FF5081E1DE2CCCDE0276D48E8D29EC363B70933786F13D14E9` | Built (`cmd /c "npm run dist"`, exit 0) and smoke-tested in real portable mode (no `MYIDM_STATE_DIR`): exit 0; `dist\MyIDM-Data\state.json` version 2 (`minimizeToTray: true`, `launchAtLogin: false`, `tasks: 0`, default `Downloads\MyIDM`); `dist\MyIDM-Data\extension` synced with 10 files and icons matching the build (`icon16` `968DF9D07FCE`, `icon32` `50F33ECBF0BA`, `icon48` `1399D0947C5F`, `icon128` `55892FEC83F8`); API auto-picked 51235 while the installed MyIDM held 51234; screenshot confirmed the new logo in the titlebar and empty state. `dist\MyIDM-Data` deleted afterwards. |
| `dist/MyIDM-Setup-1.0.0.exe` (+ `.blockmap` 0.13 MB) | **122.56 MB** (128,508,625 bytes) | `436E1AF821A7E541ABC384523EFA0DD089C786530543D89F9ADC92218B56E332` | Built; installer not executed in automated tests. |
| `dist/win-unpacked/` | **302.04 MB** | — | 1 locale (`en-US.pak`); DLLs `d3dcompiler_47.dll`, `electron_wer.dll`, `ffmpeg.dll`; `resources/`: `app.asar` 0.55 MB (includes the new icon assets), `bin/yt-dlp.exe`, `extension/` (10 files), `app-update.yml`, `elevate.exe`. |

Remaining size is mostly Electron/Chromium itself (`MyIDM.exe` 239 MB unpacked, `resources.pak` 12.6 MB, `icudtl.dat` 10.3 MB, `bin/yt-dlp.exe` 22.6 MB) plus the ~0.4 MB of high-quality icon assets in `app.asar`/resources (portable +0.4 MB, setup +0.6 MB vs the previous build).

---

### 2. Project setup
- [x] `package.json` with scripts (`start`, `test:engine`, `test:media`, `test:e2e`, `smoke:ui`, `icon`, `pack`, `dist`) and electron-builder config (portable + NSIS, x64, icons, extraResources for `bin/` and `extension/`, `afterPack` hook, size options).
- [x] Electron 45.8.2 and electron-builder 26.18.0 installed; Electron binary present.
- [x] `bin/yt-dlp.exe` 2026.12.12 bundled (~23 MB).
- [x] FFmpeg auto-detected on the dev machine (WinGet build 9.0.2 via PATH / WinGet Links).
- [x] `.gitignore` (`node_modules/`, `dist/`, logs, temp files).

### 3. Review round — 5 real issues found and fixed, plus a credit

| # | Issue found | Fix | Verified by |
|---|---|---|---|
| 1 | Closing the window quit the app and downloads stopped: `minimizeToTray` defaulted to `false`, there was no "Start with Windows" option, and no `--hidden` startup mode. | `minimizeToTray` now defaults to **true** (v1 state files migrated once to the new default; explicit `false` saved afterwards is kept). New **Start MyIDM with Windows** toggle (`launchAtLogin`): registers `HKCU\…\Run\com.myidm.app = "<exe>" --hidden` (portable entry points at `MyIDM-1.0.0-portable.exe` itself); `--hidden` starts the window hidden in the tray while the API and downloads still run. Tray Exit quits and saves active tasks for auto-resume. | Registry checked ON → entry present, OFF → removed (portable exe). Inner exe launched with `--hidden`: `startHidden=true`, `visible=false`. Portable stub forwards args (electron-builder `portable.nsi` `StdUtils.GetAllParameters` → `ExecWait … $R0`). |
| 2 | Resuming after the `.part` file was deleted or truncated kept the saved segment progress and produced a pre-sized file full of zero bytes (silent corruption). | `HttpDownload._run` compares the actual `.part` size with `_maxWritten()` (highest offset any segment claims to have written). If the file is missing or shorter, the segment list is dropped, the file is truncated to 0 and the download restarts cleanly. | Engine test 7: pause → delete `.part` → resume → SHA-256 matches; pause → truncate `.part` to 1 KB → resume → SHA-256 matches. |
| 3 | `DownloadEngine.addUrl` silently ignored a `dir` that did not exist and saved to the default folder instead. | `_resolveDir()` creates the requested folder (`mkdir -p`), rejects an existing file at that path, and throws `Cannot save to "<dir>": <reason>` instead of falling back. | Engine test 8: nested non-existent folder is created and receives the file; file-as-folder throws. |
| 4 | Two downloads started together that resolve to the same file name both picked the same target before either `.part` existed, racing on one `.part` → corrupted/missing data. | `DownloadEngine` keeps reserved target paths (`ctx.isReserved / reservePath / releasePath`); `uniquePath(dir, name, isTaken)` skips reserved names; `HttpDownload` reserves its name right after probing, `_finalize` also skips reserved/`.part` names and releases on completion, `remove()` releases too, and restored unfinished tasks are reserved on load. | Engine test 9: two concurrent 2 MB downloads both named `duplicate.bin` → `duplicate.bin` + `duplicate (1).bin`, both hashes intact and distinct, no leftover `.part`. (Still valid with `.part` files now in `.myidm-tmp`; see test 10.) |
| 5 | The "portable" exe was not really portable: it stored state, extension and cache in `%APPDATA%\MyIDM`. | When `PORTABLE_EXECUTABLE_DIR` is set, `userData` is moved to `<exe folder>\MyIDM-Data` (created on demand; falls back to `%APPDATA%\MyIDM` if read-only) before the single-instance lock. The bundled extension is synced to `MyIDM-Data\extension`. | Portable smoke run: `dist\MyIDM-Data` created with `state.json` (version 2), `extension\` (10 files) and Chromium cache. Settings → About shows `…\MyIDM-Data`. |
| + | Credit requested by the user. | "Created by **Mohamed Abdelaziz**" added to the sidebar footer (visible on the home screen), the empty-state view, and the Settings → About card. | Screenshots of populated list, empty state and Settings. |

Also fixed while testing: E2E/smoke runs (`MYIDM_STATE_DIR`) move the whole Electron `userData` to the temp folder, so they work even while the user's installed MyIDM is running (previously cache/lock collided and the test API never came up).

### 4. Size reduction

| Change | Unpacked saving | Notes |
|---|---|---|
| `electronLanguages: ["en-US"]` | ~47.5 MB (55 → 1 locale file) | `locales/` was 48.8 MB; only English UI strings are used by the app. |
| `compression: "maximum"` | — | 7-zip/NSIS compress more aggressively. |
| Extension removed from `files` (kept in `extraResources`) | duplicated ~40 KB | Shipped once under `resources/extension`. |
| `afterPack` hook removes `dxcompiler.dll` (24.6 MB), `vk_swiftshader.dll` (5.2 MB), `vulkan-1.dll` (0.9 MB), `vk_swiftshader_icd.json` | ~30.7 MB | Only used for WebGPU / software-Vulkan WebGL fallback, neither used by the plain DOM/CSS UI. `d3dcompiler_47.dll`, `libEGL.dll`, `libGLESv2.dll`, `LICENSES.chromium.html`, `resources.pak`, `icudtl.dat`, `ffmpeg.dll` and core Electron files are kept. |

| Artifact | Before opts | Current build | Saved |
|---|---|---|---|
| `dist/MyIDM-1.0.0-portable.exe` | 127.7 MB | **113.31 MB** | 14.4 MB (−11.3%) |
| `dist/MyIDM-Setup-1.0.0.exe` | 138.4 MB | **122.56 MB** | 15.8 MB (−11.4%) |
| `dist/win-unpacked/` | ~380 MB | **302.04 MB** | ~78 MB |

### 5. Documentation
- [x] `README.md` rewritten for public GitHub distribution (see §1.3).
- [x] `docs/PROJECT.md` updated: hidden temp workspace helpers in `http.js` / `HttpDownload.js` / `media.js` / `MediaTask.js`, legacy `.part` migration, `--paths home/temp` + relative `-o`, temp cleanup rules, renderer logo/empty state, scripts table (10 engine tests incl. test 10; media clean-folder assertions; E2E 21 checks; `empty-state.js`; `prepare-logo.js`; rewritten `make-icon.js`), §4.8 Icons & branding (artwork → master → generated icons → README screenshots), data flows, current build results with sizes and SHA-256 hashes.
- [x] `docs/STATUS.md` (this file) updated.

### 6. Download engine (`src/engine/`)
- [x] `http.js` — probe, redirects, Range/Content-Range parsing, Content-Disposition filenames, sanitization, `uniquePath(dir, fileName, isTaken?)` (also checks hidden-temp `.part`), hidden temp workspace (`TMP_DIR_NAME`, `tmpDirFor`, `partPathFor`, `hideOnWindows`, `ensureTmpDir`, `cleanupTmpDir`).
- [x] `SpeedLimiter.js` — shared leaky-bucket limiter.
- [x] `HttpDownload.js` — segmented multi-connection download, dynamic cooperative splitting, pause/resume, restart-safe `.part` files (now in hidden `<dir>\.myidm-tmp\<file>.part`) with size/progress consistency check, legacy root `.part` migration on resume, retries, non-range fallback, finalize rename with reservation-aware collision handling, temp-folder cleanup on finalize/remove/error, persistence. Failed rows show the URL's file name instead of "Analyzing…".
- [x] `media.js` — media host list, tool resolution, yt-dlp args (`--paths home:<dir>`, `--paths temp:<dir>\.myidm-tmp\<task id>`, relative `-o`), `mediaTmpDirFor`, metadata/options builder, error cleanup, process-tree kill, per-resolution size estimates.
- [x] `MediaTask.js` — yt-dlp task lifecycle, multi-phase progress parsing, pause/resume/cancel, per-task hidden temp folder created before spawn and cleaned on success/remove (kept on pause for `--continue`), tmp-path filtering so `filePath` stays the final output, output discovery, persistence.
- [x] `DownloadEngine.js` — queue/scheduler, EMA speed + ETA ticks, settings + v2 migration, reserved-path set, `_resolveDir`, debounced atomic `state.json`, auto-resume on next launch, graceful shutdown.

### 7. Automated tests (current)
- [x] `scripts/test-engine.js` — **10/10 passing** (see §1.4 for Test 10; tests 1–9 cover multi-connection + integrity, pause/resume, restart persistence/resume, redirect + non-range server, 404/queue concurrency/retry, speed limit, deleted/truncated `.part` resume, save-folder creation/validation, concurrent same-name downloads).
- [x] `scripts/test-media.js` — **3/3 passing**: media info + options, real yt-dlp download with hidden temp assertions, persistence restore.
- [x] `scripts/e2e-api.js` — **21/21 checks passing** against the real Electron app: `/ping` on a custom port; CORS preflight from a `chrome-extension://` origin returns 204 and echoes the origin; `https://evil.example` → 403; missing URL → 400; direct download via `POST /download` (2,848,208 bytes); completed URL re-download vs. active URL dedupe; YouTube `/media/info` (Big Buck Bunny 4K, 10 quality options); YouTube 144p download + FFmpeg merge (33.8 MB MP4, FFprobe: video 256×144 + audio, duration 634.6 s vs. 635 s metadata); `/pause` + `/resume` round-trip (11.4 MB); download folder contains only finished files (no `.myidm-tmp`/`.part`/`.ytdl` leftovers).
- [x] Migration check (ad-hoc, earlier round): v1 state with `minimizeToTray: false` loads as `true`; explicit `false` saved afterwards stays `false` (version 2).

### 8. Electron shell
- [x] `main.js` — portable data folder, `--hidden` start, single-instance lock, dark frameless window, IPC handlers, tray (new icon), launch-at-login helper, clipboard URL monitor, 400 ms snapshot push, completion notifications, tray-hide hint, clean shutdown.
- [x] Smoke-test hooks: `MYIDM_SMOKE`, `MYIDM_SMOKE_OUT`, `MYIDM_SMOKE_DELAY`, `MYIDM_SMOKE_SETTLE`, `MYIDM_STATE_DIR`, `MYIDM_SMOKE_JS`; smoke log includes window visibility (`smoke window state: visible=… startHidden=…`).
- [x] Packaged-mode extension persistence: bundled extension synced from `resources/extension` to `<userData>\extension` (content-compared copy) — installed `%APPDATA%\MyIDM\extension`, portable `MyIDM-Data\extension`. Synced icons now carry the new logo (hash-verified in `dist\MyIDM-Data\extension\icons`).
- [x] `preload.js` — `window.myidm` contextBridge API.

### 9. UI (`renderer/`)
- [x] `index.html`, `style.css`, `app.js` — dark dashboard: sidebar with live counts and credit, titlebar **new logo** + speed pill, live rows patched in place, search, pause/resume all, clear completed, add-URL modal with advanced options, media quality picker, confirm modal, settings page (5 toggles incl. Start MyIDM with Windows), toasts, clipboard prompt, empty states (new logo).
- [x] Visual smoke tests (real Electron app + screenshots reviewed): populated list with new titlebar logo + credit (`docs/screenshot-main.png`), media modal with live YouTube thumbnail + distinct per-quality sizes (`docs/screenshot-media.png`), empty state with new logo (`empty-state.js`: `emptyVisible: true`, `logoLoaded: true`, `brandLoaded: true`), plus earlier round: Add modal + advanced options, Settings (tools detection), Settings toggles, portable Settings with `MyIDM-Data` data folder.

### 10. Browser integration
- [x] `src/server/apiServer.js` — loopback API (`/ping`, `/list`, `/media/info`, `/download` incl. `forceMedia`, `/pause`, `/resume`), restricted CORS, port auto-scan 51234–51245, 2 MB body cap. Verified by E2E tests.
- [x] `extension/` MV3: `manifest.json`, `api.js`, `background.js`, `popup.html` / `popup.css` / `popup.js`, new icons in `extension/icons/`.

### 11. Build & packaging (current build)
- [x] `cmd /c "npm run dist"` succeeds: `dist/MyIDM-1.0.0-portable.exe` (**113.31 MB**), `dist/MyIDM-Setup-1.0.0.exe` (**122.56 MB**), `dist/win-unpacked/` (302.04 MB). Hashes in §1.5.
- [x] `dist/win-unpacked/`: `locales/en-US.pak` only; DLLs = `d3dcompiler_47.dll`, `electron_wer.dll`, `ffmpeg.dll`; `resources/` = `app.asar` (0.55 MB), `bin/yt-dlp.exe`, `extension/`, `app-update.yml`, `elevate.exe`.
- [x] **Current portable exe smoke-tested** in real portable mode (no `MYIDM_STATE_DIR`): see §1.5; `dist\MyIDM-Data` deleted afterwards so the release exe starts clean.
- [x] Earlier round (same build pipeline): packaged `win-unpacked\MyIDM.exe` with `--hidden` (`visible=false startHidden=true`, no GPU errors, API up, UI renders); Start-with-Windows toggle registry ON/OFF check on the portable exe; Settings tools detection (yt-dlp bundled 2026.12.12, FFmpeg found, Node.js runtime).

## Not verified / optional improvements

| Item | Detail | Impact |
|---|---|---|
| New NSIS installer not executed | `MyIDM-Setup-1.0.0.exe` built successfully, but not run/installed (the user has an installed build in `C:\Program Files\MyIDM`). Standard electron-builder NSIS behaviour expected (choosable folder, Desktop + Start-menu shortcuts, uninstall entry). | Low |
| Real Chrome/Edge load of the extension | Extension code is syntax-checked and the API contract is verified end-to-end, but "Load unpacked" + a real browser download takeover were not exercised in a browser profile here. | Medium (manual check recommended) |
| Facebook download | Host detection + yt-dlp pipeline are generic and YouTube 144p was verified end-to-end; a public Facebook video download was not run. Facebook may require cookies/login depending on the video. | Low–Medium |
| YouTube video download through the GUI | The YouTube 144p + FFmpeg merge was verified via the local API (`e2e-api.js`) and the quality picker via the media modal screenshot; a full GUI click-through download (incl. MP3 audio conversion) was not run in this round. | Low |
| `--hidden` through the portable stub | Inner exe verified directly (`startHidden=true`, `visible=false`); argument forwarding by the portable stub confirmed from electron-builder's `portable.nsi` template, not observed in the stub itself. | Low |
| Trimmed GPU DLLs on other hardware | Verified on this machine only (no stderr errors, UI renders, API/downloads work). Machines without D3D11 fall back to Chromium's CPU rasterizer. | Low |
| `bin/deno.exe` not bundled | On a PC without Node.js, YouTube may expose fewer formats. FFmpeg is expected on the user's system (auto-detected). Both are optional and documented in README. | Optional |
| No code signing | Executables are unsigned → SmartScreen warning on other machines (README explains "More info → Run anyway"). | Optional |
| Portable data folder on read-only media | `MyIDM-Data` next to the exe needs write access; otherwise the app falls back to `%APPDATA%\MyIDM`. README tells users to keep the exe in a writable folder. | Low |
| Hidden `.myidm-tmp` on non-Windows / "Show hidden items" | `attrib +h` is Windows-only (app is Windows-only); Explorer with "Show hidden items" will list `.myidm-tmp` while a download is active or paused. It is removed when empty. | Low |

## How to verify

```powershell
cmd /c "npm run test:engine"                  # All 10 engine tests passed.
cmd /c "npm run test:media"                   # All media tests passed. (internet required)
cmd /c "npm run test:e2e"                     # All E2E checks passed. (internet required, ~1 min)
cmd /c "npm run smoke:ui"                     # populated-list screenshot (temp state, port 51333)
node scripts/smoke-ui.js out.png scripts/smoke-js/empty-state.js   # empty state + logo check
node scripts/smoke-ui.js out.png scripts/smoke-js/media-modal.js   # YouTube quality picker (internet)
cmd /c "npm run icon"                         # regenerate icons from docs/brand/logo-512.png
cmd /c "npm run dist"                         # rebuild both executables into dist/
```

Portable smoke test used (no `MYIDM_STATE_DIR`, so the real `dist\MyIDM-Data` folder is exercised — delete it afterwards):

```powershell
$env:MYIDM_SMOKE='1'; $env:MYIDM_SMOKE_OUT="$env:TEMP\opencode\myidm-portable-newlogo.png"
$env:MYIDM_SMOKE_DELAY='9000'; $env:MYIDM_SMOKE_SETTLE='500'
$env:MYIDM_SMOKE_JS=(Resolve-Path scripts\smoke-js\empty-state.js).Path
Start-Process -FilePath (Resolve-Path dist\MyIDM-1.0.0-portable.exe).Path -Wait
Remove-Item -Recurse -Force dist\MyIDM-Data
```

Verify release hashes:

```powershell
Get-FileHash .\dist\MyIDM-Setup-1.0.0.exe -Algorithm SHA256
Get-FileHash .\dist\MyIDM-1.0.0-portable.exe -Algorithm SHA256
```

## Quick context for whoever continues

- Working folder: `C:\Users\Mohamed\Desktop\MyIDm`. Git is on branch `main`, remote `origin = https://github.com/mohamedmzd0/MDownload-Manager.git`. Latest commit: `866a155 MyIDM 1.0.0 - fixes, smaller build, docs` (user committed the previous round). **This round's changes are uncommitted**: modified `README.md`, `assets/icon.*`, `extension/icons/*`, `renderer/index.html`, `renderer/style.css`, `scripts/{e2e-api,make-icon,test-engine,test-media}.js`, `scripts/smoke-js/media-modal.js`, `src/engine/{HttpDownload,MediaTask,http,media}.js`, `docs/PROJECT.md`, `docs/STATUS.md`; new `docs/brand/`, `docs/screenshot-main.png`, `docs/screenshot-media.png`, `scripts/prepare-logo.js`, `scripts/smoke-js/empty-state.js`. `dist/` and `node_modules/` are ignored. Commit message suggested in README: `MyIDM 1.0.0 - new logo, README, clean download folder`.
- Release uploads (both rebuilt this round): `dist/MyIDM-Setup-1.0.0.exe` and `dist/MyIDM-1.0.0-portable.exe` — replace the old assets on the GitHub Release and paste the SHA-256 hashes from §1.5 into the release notes.
- Run npm only via `cmd /c "npm ..."` in PowerShell.
- Kill stray test `electron.exe` processes before smoke/E2E (ports 51333/51334). The user's installed MyIDM is running from `C:\Program Files\MyIDM\MyIDM.exe` (API 51234) — never kill the installed `MyIDM.exe`; tests isolate their Electron profile via `MYIDM_STATE_DIR` and the portable build auto-picks the next free API port (51235).
- `MYIDM_SMOKE_DELAY` = delay after window ready before screenshot/smoke JS; `MYIDM_SMOKE_SETTLE` = settle time after smoke JS. `scripts/smoke-ui.js` forwards `SMOKE_DELAY` (no prefix) to `MYIDM_SMOKE_DELAY`.
- Electron 45 prints a harmless deprecation warning about deprecated `console-message` arguments in smoke mode.
- Test artifacts are written to `%TEMP%`; seeded smoke-test state never touches real user downloads. Delete `dist\MyIDM-Data` after any real portable-mode smoke run.
- After changing anything in `src/`, `renderer/`, `extension/`, `assets/` or `main.js`, rebuild with `cmd /c "npm run dist"` so `dist/` matches the source.
- Logo changes: edit/replace `docs/brand/logo-source.jpg` → `node_modules\electron\dist\electron.exe scripts\prepare-logo.js` → `node scripts/make-icon.js` (or `cmd /c "npm run icon"` for the last step only) → rebuild.
