# MyIDM — Project Status

_Last updated: 2026-12-27. Status: **feature-complete, reviewed, polished and built** — code, tests, docs, new logo, README with screenshots, and both Windows executables are done. Manual checks that remain are listed at the end._

## Done

### 1. Latest round — start notifications, YouTube playlists, Arabic/English, smaller window

#### 1.1 Download-start notifications + notification click fix
- [x] New setting **`notifyOnStart`** (default `true`, Settings → Downloads → "Notify me when a download starts", `#set-notify-start`). A `Download started` notification fires once per task on its first transition to `downloading`; pause/resume does not notify again (the id stays in `startedNotified`), and tasks restored from `state.json` are pre-seeded into `startedNotified` (`restoredIds`) so auto-resume at launch does not notify.
- [x] Detection moved into a shared `notifyTaskChanges(items)` in `main.js`, called from `engine.on('change')` (immediate) and from the 400 ms UI snapshot loop. `prevStatuses` is initialized from restored engine tasks, so a fast download that completes between ticks still gets both its start and completion notification, and already-completed restored tasks do not re-notify. The playlist E2E race where the last video's completion notification was missed is fixed.
- [x] **Notification click opened Electron's default welcome window** — root cause: dev/test `MYIDM_SMOKE`/`MYIDM_STATE_DIR` runs showed real Windows toasts attributed to Electron itself, and Electron's default click handler opened its welcome window. Fix: `nativeNotificationsEnabled()` returns `app.isPackaged && process.env.MYIDM_SMOKE !== '1' && !process.env.MYIDM_STATE_DIR`; `showNotification()` still always logs `notification: <title> — <body>` for tests but only creates native toasts when enabled. New `popupNotification(title, body)` attaches `icon: assets/icon.ico` and a `click` handler calling `showMainWindow()` (restore + show + focus); shown notifications are kept referenced in `liveNotifications` until `click`/`close`/`failed` so Electron does not garbage-collect the object and lose the click handler. The tray-hide hint and `app:notify` IPC also route through it.
- [x] Notification titles/bodies and tray labels/tooltip/hide-hint localized for Arabic (`isArabic()`); `settings:set` rebuilds the tray (`createTray()` destroys the old tray first) when `language` changes.
- [x] Verified by E2E: `notification: Download started` and `notification: Download complete` logged for the direct download, the YouTube 144p download, and **every one of the 10 playlist videos** (34/34 checks).

#### 1.2 YouTube playlist downloads
- [x] `src/engine/media.js`: `isPlaylistUrl` (YouTube/YouTube Music `list=` or `/playlist`, SoundCloud `/sets/`, generic `list=` fallback); `rawInfo()` runs `yt-dlp -J --flat-playlist --playlist-end 200`; `isPlaylistData` detects `_type: playlist/multi_video` + `entries`; `summarizeInfo` returns playlist shape `{isPlaylist:true, videoCount, totalCount, duration (sum), thumbnail, entries:[{id,url,title,duration,uploader,thumbnail}], options: buildPlaylistOptions(tools)}` (generic `best, 2160p…144p, audio-mp3` with no estimated size); `MAX_PLAYLIST_ENTRIES = 200`; single-video summary unchanged.
- [x] `src/engine/DownloadEngine.js`: `addPlaylist(url, {info, option, dir})` expands the playlist into one `'media'` task per entry via `addUrl()` with pre-fetched entry info (no per-video probe spawn), saved in `<save dir>/<playlist title> [<playlist id>]` (sanitized, title ≤80 chars, id ≤48), dedupes active/paused entries by URL, returns `{tasks, dir, existing, existingCount, addedCount}`.
- [x] `main.js` `media:add` playlist branch; `src/server/apiServer.js` `/download` playlist branch (`{playlist:true, count, existingCount, existing, fileName}`); renderer media modal shows playlist meta (`Playlist • N videos [• M total] [• duration total]`), first 5 entries preview + "… and N more videos", playlist-folder note, `Download all (N)` button and translated queued toast; extension popup shows playlist meta and "Download playlist (N)".
- [x] Verified by `test-media.js` 5/5 (playlist info + expansion/download), `e2e-api.js` 34/34 (`How Search Works [PL…]` folder with 10 MP4s, dedupe, no temp leftovers, all notifications), and playlist modal screenshot `docs/screenshot-playlist.png`.

#### 1.3 Arabic / English + 20% smaller window
- [x] **Renderer i18n**: new `renderer/i18n.js` classic script loaded before `app.js`, exposes `window.MyIDMI18n` (`t`, `setLang`, `getLang`, `applyStatic`, `normalize`, `languages: ['en','ar']`); full English + Arabic dictionaries (~206 keys each; key-validation script reported 206 keys, no missing keys/translations). `renderer/index.html` static text/HTML/placeholders/titles use `data-i18n*` attributes; **Settings → About → Language** has `<select id="set-language" data-setting="language">` with English / العربية.
- [x] `renderer/app.js` uses `t(...)` for all visible strings; `applyLanguage(lang)` sets state, static attributes, `<html lang>`/`dir` (`rtl` for Arabic) and rebuilds rows/counts/header/current view; `applySnapshot` applies `snap.settings.language`; changing `#set-language` saves via `settings:set`, applies the language, then shows the translated "Settings saved" toast. `translatePhase()` translates the engine's media phases (unknown text falls back to English); speed/ETA/date formatting is localized.
- [x] **RTL CSS** appended to `renderer/style.css` (`[dir='rtl']` titlebar direction LTR, sidebar border to the left, right-aligned nav, mirrored search icon/padding, left-aligned status/tool/playlist values, toasts lower-left with right accent border, reversed toggle knob, numeric/URL fields LTR). Extension `popup.css` adds RTL status margin and `.url` LTR.
- [x] **Engine**: `defaultSettings().language = 'en'`; `_normalizeSettings()` allows only `'ar'` or `'en'`; persisted in `state.json`.
- [x] **Main**: localized notifications (start/complete/tray hint) and tray menu/tooltip; tray rebuilds on language change.
- [x] **Extension follows the desktop language**: `/ping` returns `language`; `extension/popup.js` has en/ar `POPUP_DICTS` + `pt()` + `applyPopupLang()` (RTL), initializes from `navigator.language` then switches to `/ping.language` and sends `myidm:setLang`; `extension/popup.html` uses `data-i18n`; `extension/background.js` has en/ar `BG_DICTS` + `bt()` + `setBgLang()`, persists `myidm_lang` in `chrome.storage.local`, localizes context menus and added/exists/invalid-link notifications, and listens for `myidm:setLang`. Dictionary key checks passed (37 popup keys, 6 background keys, no missing en/ar) and syntax checks are clean; the extension was not manually reloaded in Chrome/Edge this round (see Not verified).
- [x] **Window 20% smaller**: `main.js` `createWindow` default **1008×656** (was 1260×820), minimum **860×540** (was 980×640).
- [x] Verified by `scripts/smoke-js/language-ar.js` (dev Electron smoke): initial `lang: en / dir: ltr`; after selecting Arabic `lang: ar / dir: rtl`, view title `الإعدادات`, nav `كل التنزيلات`, new-download button `تنزيل جديد`, start-notification toggle `أعلمني عند بدء التنزيل`, language label `اللغة`, saved `settings.language: "ar"`, select value `ar`, toast `تم حفظ الإعدادات`, window inner size `1010×658`; screenshot `docs/screenshot-ar.png` visually confirmed RTL Settings layout, sidebar on the right, Arabic labels, toggles and tray look correct.

#### 1.4 Tests this round
- [x] `node scripts/test-engine.js` — **10/10 passing** after the language/window changes.
- [x] `node scripts/test-media.js` — **5/5 passing** (single media, hidden temp folder, persistence, playlist info, playlist expansion + real first-entry download; needs internet).
- [x] `node scripts/e2e-api.js` — **34/34 checks passing** against the real Electron app, including playlist expansion/download of all 10 videos and start + completion notification logs for every video (needs internet, ~2–3 min).
- [x] `node scripts/smoke-ui.js docs/screenshot-ar.png scripts/smoke-js/language-ar.js` — passed (details in §1.3); `docs/screenshot-playlist.png` from `media-modal-playlist.js` reviewed earlier.
- [x] `node --check` clean on `main.js`, `renderer/i18n.js`, `renderer/app.js`, `src/engine/DownloadEngine.js`, `src/engine/media.js`, `src/server/apiServer.js`, `extension/popup.js`, `extension/background.js`, `extension/api.js`, `scripts/smoke-js/language-ar.js`.
- [x] Renderer/extension dictionary validation: renderer 206 keys with no missing English/Arabic entries; popup 37 keys and background 6 keys with no missing en/ar entries.

#### 1.4b Creator credit — link + larger text
- [x] The **Mohamed Abdelaziz** credit is now a link to `https://mohamed-eldeeb.web.app` (opens in the default browser via `target="_blank" rel="noopener noreferrer"` → `main.js` `setWindowOpenHandler` → `shell.openExternal`; no in-app navigation) in all three places: sidebar footer, empty-state view, and Settings → About ("Created by" line). Updated in `renderer/index.html`, `renderer/i18n.js` (en/ar `sidebar.credit` and `empty.all.credit`) and `README.md`; fallback HTML matches the dictionaries.
- [x] The creator name is larger and bolder: sidebar link `14px` (from `11px` credit), empty-state link `15.5px` (from `11.5px`), About link `15px` (from `12px`); accent-soft color (`#7cc4ff`, white + underline on hover) via the shared `.credit-link` class in `renderer/style.css`.
- [x] Verified with new `scripts/smoke-js/credit.js` (real Electron): all 3 links report `href=https://mohamed-eldeeb.web.app`, `target=_blank`, `rel=noopener noreferrer`, `fontWeight=700`, sizes `14px` / `15.5px` / `15px`, About line `13.5px`; screenshots reviewed for Settings/About, empty state, and Arabic RTL (`language-ar.js` still passes: en/ltr → ar/rtl, saved `language: "ar"`, toast `تم حفظ الإعدادات`), where the Arabic sidebar reads `صنعه Mohamed Abdelaziz` with the same link styling. `docs/screenshot-main.png` and `docs/screenshot-ar.png` were refreshed to show the new window size + larger linked credit. `node scripts/test-engine.js` re-run: 10/10 passed.

#### 1.5 Build & portable smoke (this round)
| Artifact | Size | SHA-256 | Status |
|---|---|---|---|
| `dist/MyIDM-1.0.0-portable.exe` | **113.33 MB** (118,829,958 bytes) | `F23C00EA2636AD18A5CE5281A08AEA2B92918DBFBE6A6CB3129F5CA3E814089A` | Built with `cmd /c "npm run dist"` (exit 0). Real portable smoke run 1 (no `MYIDM_STATE_DIR`, `empty-state.js`): exit 0; `dist\MyIDM-Data\state.json` version 2 with **`language: "en"`** (default), `notifyOnStart: true`, `notifyOnComplete: true`, `minimizeToTray: true`, `launchAtLogin: false`, default `Downloads\MyIDM`, `tasks: []`; extension synced (10 files, icon hashes match the build); screenshot written. Real portable smoke run 2 (`language-ar.js`): exit 0; state saved `language: "ar"`; packaged screenshot shows the Arabic RTL Settings page; `dist\MyIDM-Data` deleted after each run. **Rebuilt after the creator-link change** (`cmd /c "npm run dist"`, exit 0): `app.asar` contains 4 link references in `renderer/i18n.js` + 3 in `renderer/index.html` + the enlarged `.credit-link` CSS; portable smoke run 3 (`credit.js`): exit 0, state `language: "en"`, `notifyOnStart: true`, packaged screenshot confirms the larger blue linked credit in Settings → About and the sidebar; `dist\MyIDM-Data` deleted afterwards. |
| `dist/MyIDM-Setup-1.0.0.exe` (+ `.blockmap` 0.13 MB / 135,206 bytes) | **122.57 MB** (128,521,860 bytes) | `2574D8CC24BA60AF2C64DDD74837DE01E74C82CC125107108F5C4BFBFDCBFF95` | Built; installer not executed in automated tests. |
| `dist/win-unpacked/` | **302.10 MB** | — | `resources/app.asar` 634,338 bytes (0.60 MB; includes new `renderer/i18n.js`, updated `main.js` with `liveNotifications` / `nativeNotificationsEnabled` / window 1008×656, and `assets/icon.{ico,png}`); `resources/extension/` 10 files; `resources/bin/yt-dlp.exe`; `app-update.yml`; `elevate.exe`. |

Also verified in dev Electron: English smoke (`empty-state.js`) returned `{emptyVisible: true, title: "No media downloads yet", logoLoaded: true, brandLoaded: true}` after the notification and i18n changes.

### 2. Public-release polish round — logo, clean folder, README (previous round)

#### 2.1 New logo & icon pipeline
- [x] The user's new artwork (purple 3D folder, lime-green lightning bolt + check mark, off-white background) recovered from the attached image and saved as `docs/brand/logo-source.jpg` (1254×1254 JPEG).
- [x] `scripts/prepare-logo.js` (new, run once with the Electron binary because Node has no JPEG decoder): decodes the artwork, detects the background colour (rgb 253,253,251) and artwork bounds (742×713), crops a square at 86% fill, area-resamples to 512×512, applies a rounded-corner transparent mask (radius 112, margin 8) → `docs/brand/logo-512.png` (244,929 bytes). The off-white background stays inside the rounded tile so flood-fill cannot leak into the logo's white separator strip.
- [x] `scripts/make-icon.js` rewritten as a dependency-free generator that reads the master PNG (PNG decode + premultiplied area resample + PNG-in-ICO writer; old SDF blue icon removed) → `assets/icon.png` (512, 244,929 B, SHA-256 `502DCD896A21…`), `assets/icon.ico` (16/24/32/48/64/128/256, 135,968 B, SHA-256 `5073C7918BF8…`), `extension/icons/icon{16,32,48,128}.png` (859 / 2,698 / 5,426 / 29,012 B). Visual check confirmed the icons match the uploaded artwork with clean rounded corners.
- [x] Renderer branding replaced: `renderer/index.html` titlebar logo (`<img src="../assets/icon.png">` 28 px, was inline blue→cyan SVG) and empty-state icon (72 px, was cloud icon); `renderer/style.css` `.brand-logo img` (purple drop-shadow) and `.empty-icon` styling. CSP already allowed self images.
- [x] Verified in running app: dev smoke screenshot + real portable exe (`logoLoaded: true`, `brandLoaded: true`; titlebar and empty state show the new logo). README header uses `docs/brand/logo-512.png`.

#### 2.2 Hidden temp workspace — clean download folder
- [x] Problem: large splits left `.part` files visible in the download folder (HTTP) and yt-dlp wrote fragments/`.part`/merge files next to the output.
- [x] `src/engine/http.js`: `TMP_DIR_NAME = '.myidm-tmp'`, `tmpDirFor(dir)`, `partPathFor(dir, fileName)`, `hideOnWindows(p)` (`attrib +h`, once per process, best-effort), `ensureTmpDir(dir)`, `cleanupTmpDir(dir)` (removes the folder only when empty). `uniquePath` now checks the hidden-temp `.part` too.
- [x] `src/engine/HttpDownload.js`: `.part` lives at `<dir>\.myidm-tmp\<fileName>.part`; legacy v1.0.0 tasks with `<dir>\<file>.part` saved in `state.json` keep that path as `_legacyPartPath` and move it into `.myidm-tmp` on the next start (or discard it if a new-layout `.part` exists); `_finalize`, `remove(deleteFile)` and error paths clean the empty temp folder; `uniquePath` / finalize collision checks skip hidden-temp `.part` files.
- [x] `src/engine/media.js`: `mediaTmpDirFor(dir, taskId)` → `<dir>\.myidm-tmp\<task id>`; `buildDownloadArgs` now passes `--paths home:<dir>`, `--paths temp:<dir>\.myidm-tmp\<task id>` and a **relative** `-o <base>.%(ext)s`. Verified with the bundled yt-dlp: while downloading, `temp\sample-5s.mp4.part` exists and `home` is empty; at the end the finished file is in `home` and `temp` is empty.
- [x] `src/engine/MediaTask.js`: creates/hides `.myidm-tmp` before spawning, `_tmpDir()`, `_cleanupTmp(force)` (always on success and `remove()`, empty-only on error/pause — partial data stays hidden for `--continue` resume), `finally` cleanup; `Destination` / `Merger` / `ExtractAudio` paths inside `.myidm-tmp` are ignored so `filePath` keeps pointing at the final output.
- [x] Result: the download folder root only shows finished files. While something is downloading or paused, the hidden `.myidm-tmp` folder exists (Explorer hides it by default; `attrib` shows `H`) and it is removed automatically once empty. README explains this in "How to use" and the troubleshooting table.

#### 2.3 README & screenshots
- [x] `README.md` fully rewritten for a non-technical audience: centered logo + title, **"100% free — no ads, no account, no trial"** line, **Why MyIDM? (benefits)** table (YouTube videos with 4K/1080p/… quality picker, Facebook videos/Reels/`fb.watch`, video or **MP3** audio, 20+ media sites, 8 parallel connections, pause/resume across restarts, **clean download folder**, queue + speed limit, Chrome/Edge extension, tray + start with Windows, clipboard monitor, free), **Screenshots** section, step-by-step **Download & install** from the GitHub Releases page (`https://github.com/mohamedmzd0/MDownload-Manager/releases/latest`; Setup vs portable table; SmartScreen "More info → Run anyway"; browser "Keep anyway"; installer steps; portable `MyIDM-Data`), requirements (FFmpeg optional, Node/Deno optional, yt-dlp bundled), browser-extension setup, how to use (incl. `.myidm-tmp`), troubleshooting table (incl. `.myidm-tmp` row), developer sections (layout, run from source, icons workflow, tests, build + size optimizations, publish a release, local API), settings table and state locations.
- [x] `docs/screenshot-main.png` — populated main window (new logo in titlebar, credit in sidebar). `docs/screenshot-media.png` — YouTube media modal with thumbnail and 10 quality options (Best / 4K → 144p / Audio only — MP3); `scripts/smoke-js/media-modal.js` rewrites the smoke-temp save folder to `Downloads\MyIDM` for the screenshot only.
- [x] `scripts/smoke-js/empty-state.js` (new) — switches to the empty Media view, reports `emptyVisible`, `title`, `logoLoaded`, `brandLoaded`, `brandSrc` (used for the logo visual check).

#### 2.4 Tests this round (all passing)
- [x] `scripts/test-engine.js` — **10/10**. New Test 10: paused `.part` is inside `<dir>\.myidm-tmp`, the download folder root only contains `.myidm-tmp`, the folder has the Windows hidden (`H`) attribute (`attrib`), resume completes with matching SHA-256, the empty temp folder is removed and only `test-file.bin` remains; a simulated legacy v1.0.0 state (`partPath` = `<dir>\test-file.bin.part`) migrates the `.part` into `.myidm-tmp` on resume, completes with matching hash, leaves no root `.part` and removes the temp folder.
- [x] `scripts/test-media.js` — **3/3**. Added assertions: `--paths home:<dir>` and `--paths temp:<dir>\.myidm-tmp\<task id>` passed to yt-dlp, relative `-o demo.%(ext)s`, finished file directly in the download folder, no leftover partial files, hidden temp folder removed after completion.
- [x] `scripts/e2e-api.js` — **all 21 checks pass**. Added: download folder contains only finished files (no `.myidm-tmp`, `.part`, `.ytdl`, `.tmp`, `.temp` leftovers; finished HTTP and YouTube files in the root).
- [x] Syntax check (`node --check`) clean on all changed JS: `http.js`, `HttpDownload.js`, `media.js`, `MediaTask.js`, `make-icon.js`, `prepare-logo.js`, `test-engine.js`, `test-media.js`, `e2e-api.js`, `smoke-js/media-modal.js`, `smoke-js/empty-state.js`, `renderer/app.js`.

#### 2.5 Build & verification (previous round)
| Artifact | Size | SHA-256 | Status |
|---|---|---|---|
| `dist/MyIDM-1.0.0-portable.exe` | **113.33 MB** (118,829,958 bytes) | `F23C00EA2636AD18A5CE5281A08AEA2B92918DBFBE6A6CB3129F5CA3E814089A` | Built (`cmd /c "npm run dist"`, exit 0) and smoke-tested in real portable mode (no `MYIDM_STATE_DIR`): exit 0; `dist\MyIDM-Data\state.json` version 2 (`language: "en"`, `notifyOnStart: true`, `minimizeToTray: true`, `launchAtLogin: false`, `tasks: []`, default `Downloads\MyIDM`); `dist\MyIDM-Data\extension` synced with 10 files and icons matching the build (`icon16` `968DF9D07FCE`, `icon32` `50F33ECBF0BA`, `icon48` `1399D0947C5F`, `icon128` `55892FEC83F8`); second portable smoke with `language-ar.js` saved `language: "ar"` and showed the Arabic RTL Settings page. `dist\MyIDM-Data` deleted afterwards. Details in §1.5. |
| `dist/MyIDM-Setup-1.0.0.exe` (+ `.blockmap` 0.13 MB) | **122.57 MB** (128,521,860 bytes) | `2574D8CC24BA60AF2C64DDD74837DE01E74C82CC125107108F5C4BFBFDCBFF95` | Built; installer not executed in automated tests. |
| `dist/win-unpacked/` | **302.10 MB** | — | 1 locale (`en-US.pak`); DLLs `d3dcompiler_47.dll`, `electron_wer.dll`, `ffmpeg.dll`; `resources/`: `app.asar` 0.60 MB (634,338 bytes, includes the icon assets and `renderer/i18n.js`), `bin/yt-dlp.exe`, `extension/` (10 files), `app-update.yml`, `elevate.exe`. |

Remaining size is mostly Electron/Chromium itself (`MyIDM.exe` 239 MB unpacked, `resources.pak` 12.6 MB, `icudtl.dat` 10.3 MB, `bin/yt-dlp.exe` 22.6 MB) plus the ~0.4 MB of high-quality icon assets in `app.asar`/resources (portable +0.4 MB, setup +0.6 MB vs the previous build).

---

### 3. Project setup
- [x] `package.json` with scripts (`start`, `test:engine`, `test:media`, `test:e2e`, `smoke:ui`, `icon`, `pack`, `dist`) and electron-builder config (portable + NSIS, x64, icons, extraResources for `bin/` and `extension/`, `afterPack` hook, size options).
- [x] Electron 45.8.2 and electron-builder 26.18.0 installed; Electron binary present.
- [x] `bin/yt-dlp.exe` 2026.12.12 bundled (~23 MB).
- [x] FFmpeg auto-detected on the dev machine (WinGet build 9.0.2 via PATH / WinGet Links).
- [x] `.gitignore` (`node_modules/`, `dist/`, logs, temp files).

### 4. Review round — 5 real issues found and fixed, plus a credit

| # | Issue found | Fix | Verified by |
|---|---|---|---|
| 1 | Closing the window quit the app and downloads stopped: `minimizeToTray` defaulted to `false`, there was no "Start with Windows" option, and no `--hidden` startup mode. | `minimizeToTray` now defaults to **true** (v1 state files migrated once to the new default; explicit `false` saved afterwards is kept). New **Start MyIDM with Windows** toggle (`launchAtLogin`): registers `HKCU\…\Run\com.myidm.app = "<exe>" --hidden` (portable entry points at `MyIDM-1.0.0-portable.exe` itself); `--hidden` starts the window hidden in the tray while the API and downloads still run. Tray Exit quits and saves active tasks for auto-resume. | Registry checked ON → entry present, OFF → removed (portable exe). Inner exe launched with `--hidden`: `startHidden=true`, `visible=false`. Portable stub forwards args (electron-builder `portable.nsi` `StdUtils.GetAllParameters` → `ExecWait … $R0`). |
| 2 | Resuming after the `.part` file was deleted or truncated kept the saved segment progress and produced a pre-sized file full of zero bytes (silent corruption). | `HttpDownload._run` compares the actual `.part` size with `_maxWritten()` (highest offset any segment claims to have written). If the file is missing or shorter, the segment list is dropped, the file is truncated to 0 and the download restarts cleanly. | Engine test 7: pause → delete `.part` → resume → SHA-256 matches; pause → truncate `.part` to 1 KB → resume → SHA-256 matches. |
| 3 | `DownloadEngine.addUrl` silently ignored a `dir` that did not exist and saved to the default folder instead. | `_resolveDir()` creates the requested folder (`mkdir -p`), rejects an existing file at that path, and throws `Cannot save to "<dir>": <reason>` instead of falling back. | Engine test 8: nested non-existent folder is created and receives the file; file-as-folder throws. |
| 4 | Two downloads started together that resolve to the same file name both picked the same target before either `.part` existed, racing on one `.part` → corrupted/missing data. | `DownloadEngine` keeps reserved target paths (`ctx.isReserved / reservePath / releasePath`); `uniquePath(dir, name, isTaken)` skips reserved names; `HttpDownload` reserves its name right after probing, `_finalize` also skips reserved/`.part` names and releases on completion, `remove()` releases too, and restored unfinished tasks are reserved on load. | Engine test 9: two concurrent 2 MB downloads both named `duplicate.bin` → `duplicate.bin` + `duplicate (1).bin`, both hashes intact and distinct, no leftover `.part`. (Still valid with `.part` files now in `.myidm-tmp`; see test 10.) |
| 5 | The "portable" exe was not really portable: it stored state, extension and cache in `%APPDATA%\MyIDM`. | When `PORTABLE_EXECUTABLE_DIR` is set, `userData` is moved to `<exe folder>\MyIDM-Data` (created on demand; falls back to `%APPDATA%\MyIDM` if read-only) before the single-instance lock. The bundled extension is synced to `MyIDM-Data\extension`. | Portable smoke run: `dist\MyIDM-Data` created with `state.json` (version 2), `extension\` (10 files) and Chromium cache. Settings → About shows `…\MyIDM-Data`. |
| + | Credit requested by the user. | "Created by **Mohamed Abdelaziz**" added to the sidebar footer (visible on the home screen), the empty-state view, and the Settings → About card. | Screenshots of populated list, empty state and Settings. |

Also fixed while testing: E2E/smoke runs (`MYIDM_STATE_DIR`) move the whole Electron `userData` to the temp folder, so they work even while the user's installed MyIDM is running (previously cache/lock collided and the test API never came up).

### 5. Size reduction

| Change | Unpacked saving | Notes |
|---|---|---|
| `electronLanguages: ["en-US"]` | ~47.5 MB (55 → 1 locale file) | `locales/` was 48.8 MB; only English UI strings are used by the app. |
| `compression: "maximum"` | — | 7-zip/NSIS compress more aggressively. |
| Extension removed from `files` (kept in `extraResources`) | duplicated ~40 KB | Shipped once under `resources/extension`. |
| `afterPack` hook removes `dxcompiler.dll` (24.6 MB), `vk_swiftshader.dll` (5.2 MB), `vulkan-1.dll` (0.9 MB), `vk_swiftshader_icd.json` | ~30.7 MB | Only used for WebGPU / software-Vulkan WebGL fallback, neither used by the plain DOM/CSS UI. `d3dcompiler_47.dll`, `libEGL.dll`, `libGLESv2.dll`, `LICENSES.chromium.html`, `resources.pak`, `icudtl.dat`, `ffmpeg.dll` and core Electron files are kept. |

| Artifact | Before opts | Current build | Saved |
|---|---|---|---|
| `dist/MyIDM-1.0.0-portable.exe` | 127.7 MB | **113.33 MB** | 14.4 MB (−11.3%) |
| `dist/MyIDM-Setup-1.0.0.exe` | 138.4 MB | **122.57 MB** | 15.8 MB (−11.4%) |
| `dist/win-unpacked/` | ~380 MB | **302.10 MB** | ~78 MB |

### 6. Documentation
- [x] `README.md` rewritten for public GitHub distribution (see §2.3).
- [x] `docs/PROJECT.md` updated: hidden temp workspace helpers in `http.js` / `HttpDownload.js` / `media.js` / `MediaTask.js`, legacy `.part` migration, `--paths home/temp` + relative `-o`, temp cleanup rules, renderer logo/empty state, scripts table (10 engine tests incl. test 10; media clean-folder assertions; E2E 21 checks; `empty-state.js`; `prepare-logo.js`; rewritten `make-icon.js`), §4.8 Icons & branding (artwork → master → generated icons → README screenshots), data flows, current build results with sizes and SHA-256 hashes.
- [x] `docs/STATUS.md` (this file) updated.

### 7. Download engine (`src/engine/`)
- [x] `http.js` — probe, redirects, Range/Content-Range parsing, Content-Disposition filenames, sanitization, `uniquePath(dir, fileName, isTaken?)` (also checks hidden-temp `.part`), hidden temp workspace (`TMP_DIR_NAME`, `tmpDirFor`, `partPathFor`, `hideOnWindows`, `ensureTmpDir`, `cleanupTmpDir`).
- [x] `SpeedLimiter.js` — shared leaky-bucket limiter.
- [x] `HttpDownload.js` — segmented multi-connection download, dynamic cooperative splitting, pause/resume, restart-safe `.part` files (now in hidden `<dir>\.myidm-tmp\<file>.part`) with size/progress consistency check, legacy root `.part` migration on resume, retries, non-range fallback, finalize rename with reservation-aware collision handling, temp-folder cleanup on finalize/remove/error, persistence. Failed rows show the URL's file name instead of "Analyzing…".
- [x] `media.js` — media host list, **playlist detection (`isPlaylistUrl`)**, tool resolution, yt-dlp args (`-J --flat-playlist --playlist-end 200` for info; `--paths home:<dir>`, `--paths temp:<dir>\.myidm-tmp\<task id>`, relative `-o` for downloads), `mediaTmpDirFor`, metadata/options builder incl. **playlist summary (`isPlaylist`, `videoCount`, `totalCount`, `entries`) and `buildPlaylistOptions`**, error cleanup, process-tree kill, per-resolution size estimates.
- [x] `MediaTask.js` — yt-dlp task lifecycle, multi-phase progress parsing, pause/resume/cancel, per-task hidden temp folder created before spawn and cleaned on success/remove (kept on pause for `--continue`), tmp-path filtering so `filePath` stays the final output, output discovery, persistence. Playlist entry tasks use pre-fetched entry info (no probe spawn).
- [x] `DownloadEngine.js` — queue/scheduler, EMA speed + ETA ticks, settings + v2 migration (`notifyOnStart` default true), reserved-path set, `_resolveDir`, **`addPlaylist()` expansion into `<save dir>/<playlist title> [<id>]` with dedupe**, debounced atomic `state.json`, auto-resume on next launch, graceful shutdown.

### 8. Automated tests (current)
- [x] `scripts/test-engine.js` — **10/10 passing** (see §2.4 for Test 10; tests 1–9 cover multi-connection + integrity, pause/resume, restart persistence/resume, redirect + non-range server, 404/queue concurrency/retry, speed limit, deleted/truncated `.part` resume, save-folder creation/validation, concurrent same-name downloads).
- [x] `scripts/test-media.js` — **5/5 passing**: media info + options, real yt-dlp download with hidden temp assertions, persistence restore, **playlist info** (10 videos, generic options, `isPlaylistUrl`), **playlist expansion + real download** of the first entry into the playlist folder with dedupe.
- [x] `scripts/e2e-api.js` — **34/34 checks passing** against the real Electron app: `/ping` on a custom port; CORS preflight from a `chrome-extension://` origin returns 204 and echoes the origin; `https://evil.example` → 403; missing URL → 400; direct download via `POST /download` (2,848,208 bytes); completed URL re-download vs. active URL dedupe; YouTube `/media/info` (Big Buck Bunny 4K, 10 quality options); YouTube 144p download + FFmpeg merge (33.8 MB MP4, FFprobe: video 256×144 + audio, duration 634.6 s vs. 635 s metadata); **start notification logged** for the YouTube download and **completion notification** for the direct file; `/pause` + `/resume` round-trip (11.4 MB); **playlist** `/media/info` ("How Search Works", 10 videos), `/download` expansion (10 tasks, `playlist:true`, `count:10`), re-add dedupe (`existing:true`, `existingCount:10`), all 10 videos completed into `How Search Works [PL…]` as 10 MP4s with content, no `.myidm-tmp` left, start + completion notifications logged for every video; download folder contains only finished files (no `.myidm-tmp`/`.part`/`.ytdl` leftovers).
- [x] Migration check (ad-hoc, earlier round): v1 state with `minimizeToTray: false` loads as `true`; explicit `false` saved afterwards stays `false` (version 2).

### 9. Electron shell
- [x] `main.js` — portable data folder, `--hidden` start, single-instance lock, dark frameless window **1008×656 / min 860×540** (20% smaller), IPC handlers, tray (new icon, rebuilt when language changes, localized labels/tooltip), launch-at-login helper, clipboard URL monitor, 400 ms snapshot push, **start + completion notifications** via shared `notifyTaskChanges()` (engine `change` + 400 ms loop; `startedNotified` seeded from `restoredIds`, `prevStatuses` seeded from restored tasks), **native toast gating** (`nativeNotificationsEnabled`) + `popupNotification()` with `icon.ico` and click → `showMainWindow()`, localized notifications/tray-hide hint, clean shutdown.
- [x] Smoke-test hooks: `MYIDM_SMOKE`, `MYIDM_SMOKE_OUT`, `MYIDM_SMOKE_DELAY`, `MYIDM_SMOKE_SETTLE`, `MYIDM_STATE_DIR`, `MYIDM_SMOKE_JS`; smoke log includes window visibility (`smoke window state: visible=… startHidden=…`).
- [x] Packaged-mode extension persistence: bundled extension synced from `resources/extension` to `<userData>\extension` (content-compared copy) — installed `%APPDATA%\MyIDM\extension`, portable `MyIDM-Data\extension`. Synced icons now carry the new logo (hash-verified in `dist\MyIDM-Data\extension\icons`).
- [x] `preload.js` — `window.myidm` contextBridge API.

### 10. UI (`renderer/`)
- [x] `i18n.js`, `index.html`, `style.css`, `app.js` — dark dashboard: sidebar with live counts and credit, titlebar **new logo** + speed pill, live rows patched in place, search, pause/resume all, clear completed, add-URL modal with advanced options, media quality picker (single video + playlist preview), confirm modal, settings page (6 toggles incl. **Notify me when a download starts** and Start MyIDM with Windows, plus **Language** select `#set-language` English/العربية in the About card), toasts, clipboard prompt, empty states (new logo). All visible strings translated via `renderer/i18n.js` (`window.MyIDMI18n`, en/ar dictionaries, `data-i18n*` attributes, `t()` in `app.js`); live language switching with `applyLanguage()`; Arabic RTL layout via `[dir='rtl']` CSS; localized media phases, speed/ETA/date.
- [x] Visual smoke tests (real Electron app + screenshots reviewed): populated list with new titlebar logo + credit (`docs/screenshot-main.png`), media modal with live YouTube thumbnail + distinct per-quality sizes (`docs/screenshot-media.png`), **playlist modal** (`docs/screenshot-playlist.png`: "How Search Works", meta `Playlist • 10 videos • 27:29 total`, 5 preview rows + `… and 5 more videos`, 10 generic quality options, `Download all (10)` button; `media-modal-playlist.js` returned `playlistHidden: false`, thumbnail loaded), **Arabic RTL Settings** (`docs/screenshot-ar.png`, `language-ar.js`: en/ltr → ar/rtl, translated labels, saved `language: "ar"`), empty state with new logo (`empty-state.js`: `emptyVisible: true`, `logoLoaded: true`, `brandLoaded: true`), **Settings toggles** (`settings-toggles.js`: `{tray:true, launch:false, notifyStart:true, notify:true}`), plus earlier round: Add modal + advanced options, Settings (tools detection), portable Settings with `MyIDM-Data` data folder.

### 11. Browser integration
- [x] `src/server/apiServer.js` — loopback API (`/ping`, `/list`, `/media/info`, `/download` incl. `forceMedia` and **playlist expansion**, `/pause`, `/resume`), restricted CORS, port auto-scan 51234–51245, 2 MB body cap. `/ping` now also returns `language: engine.settings.language || 'en'`. `/download` on a playlist URL fetches the info, expands via `engine.addPlaylist` and returns `{playlist:true, count, existingCount, existing, fileName}`, falling back to a normal media task when the URL turns out to be a single video. Verified by E2E tests.
- [x] `extension/` MV3: `manifest.json`, `api.js`, `background.js`, `popup.html` / `popup.css` / `popup.js`, new icons in `extension/icons/`. Popup and background localized for English/Arabic (RTL) with `POPUP_DICTS` / `BG_DICTS`, following `/ping.language`, persisting `myidm_lang` in `chrome.storage.local`, updating context menus via `myidm:setLang`; static dictionary key validation and syntax checks passed, but not manually loaded in Chrome/Edge this round.

### 12. Build & packaging (current build, this round)
- [x] `cmd /c "npm run dist"` succeeds (latest rebuild includes the creator link + larger credit): `dist/MyIDM-1.0.0-portable.exe` (**113.33 MB** / 118,829,958 bytes, SHA-256 `F23C00EA2636AD18A5CE5281A08AEA2B92918DBFBE6A6CB3129F5CA3E814089A`), `dist/MyIDM-Setup-1.0.0.exe` (**122.57 MB** / 128,521,860 bytes, SHA-256 `2574D8CC24BA60AF2C64DDD74837DE01E74C82CC125107108F5C4BFBFDCBFF95`), `dist/win-unpacked/` (302.10 MB). Hashes also in §1.5 / §2.5.
- [x] `dist/win-unpacked/`: `locales/en-US.pak` only; DLLs = `d3dcompiler_47.dll`, `electron_wer.dll`, `ffmpeg.dll`; `resources/` = `app.asar` (634,338 bytes, includes `renderer/i18n.js` and updated `main.js`), `bin/yt-dlp.exe`, `extension/` (10 files), `app-update.yml`, `elevate.exe`.
- [x] **Current portable exe smoke-tested twice** in real portable mode (no `MYIDM_STATE_DIR`): default English (`empty-state.js`, state `language: "en"`, `notifyOnStart: true`) and Arabic (`language-ar.js`, state `language: "ar"`, RTL screenshot verified); both exit 0, extension synced; `dist\MyIDM-Data` deleted afterwards so the release exe starts clean. See §1.5.
- [x] Earlier round (same build pipeline): packaged `win-unpacked\MyIDM.exe` with `--hidden` (`visible=false startHidden=true`, no GPU errors, API up, UI renders); Start-with-Windows toggle registry ON/OFF check on the portable exe; Settings tools detection (yt-dlp bundled 2026.12.12, FFmpeg found, Node.js runtime).

## Not verified / optional improvements

| Item | Detail | Impact |
|---|---|---|
| New NSIS installer not executed | `MyIDM-Setup-1.0.0.exe` built successfully, but not run/installed (the user has an installed build in `C:\Program Files\MyIDM`). Standard electron-builder NSIS behaviour expected (choosable folder, Desktop + Start-menu shortcuts, uninstall entry). | Low |
| Real Chrome/Edge load of the extension | Extension code (including the new English/Arabic popup + background localization, RTL CSS and `myidm:setLang` flow) is syntax-checked and dictionary keys are validated, and the API contract is verified end-to-end, but "Load unpacked", a real browser download takeover and the localized popup/context menus in Arabic were not exercised in a browser profile here. | Medium (manual check recommended) |
| Facebook download | Host detection + yt-dlp pipeline are generic and YouTube 144p was verified end-to-end; a public Facebook video download was not run. Facebook may require cookies/login depending on the video. | Low–Medium |
| YouTube video download through the GUI | The YouTube 144p + FFmpeg merge was verified via the local API (`e2e-api.js`) and the quality picker via the media modal screenshot; a full GUI click-through download (incl. MP3 audio conversion) was not run in this round. | Low |
| Playlist GUI click-through | Playlist expansion, 10-video download, folder layout, dedupe and notifications were verified end-to-end through the real app's local API (`e2e-api.js`) and the playlist modal was verified/screenshot via `media-modal-playlist.js`; clicking "Download all" in the GUI itself and the extension popup playlist button were not clicked in a real browser. | Low |
| Start notification toast appearance & click | Start/completion notifications are verified through the logged `notification: …` lines in real Electron runs. Native toasts are gated to packaged non-test runs (`nativeNotificationsEnabled()`), so dev/test runs never create the "Electron"-labelled toast; clicking a real toast calls `showMainWindow()` (icon + click handler in `popupNotification()`), but the click itself was not manually exercised on a packaged Windows toast — Windows notification settings also control whether toasts appear. | Low |
| Language completeness in the real OS/browser chrome | App UI + Arabic RTL layout were smoke-tested and screenshotted; Arabic tray menu/notifications and the extension popup/context menus follow the same dictionaries + `/ping.language` but were not visually inspected inside the extension popup or Windows notification center. Dynamic network/yt-dlp error text remains in English. | Low |
| `--hidden` through the portable stub | Inner exe verified directly (`startHidden=true`, `visible=false`); argument forwarding by the portable stub confirmed from electron-builder's `portable.nsi` template, not observed in the stub itself. | Low |
| Trimmed GPU DLLs on other hardware | Verified on this machine only (no stderr errors, UI renders, API/downloads work). Machines without D3D11 fall back to Chromium's CPU rasterizer. | Low |
| `bin/deno.exe` not bundled | On a PC without Node.js, YouTube may expose fewer formats. FFmpeg is expected on the user's system (auto-detected). Both are optional and documented in README. | Optional |
| No code signing | Executables are unsigned → SmartScreen warning on other machines (README explains "More info → Run anyway"). | Optional |
| Portable data folder on read-only media | `MyIDM-Data` next to the exe needs write access; otherwise the app falls back to `%APPDATA%\MyIDM`. README tells users to keep the exe in a writable folder. | Low |
| Hidden `.myidm-tmp` on non-Windows / "Show hidden items" | `attrib +h` is Windows-only (app is Windows-only); Explorer with "Show hidden items" will list `.myidm-tmp` while a download is active or paused. It is removed when empty. | Low |

## How to verify

```powershell
cmd /c "npm run test:engine"                  # All 10 engine tests passed.
cmd /c "npm run test:media"                   # All media tests passed (5 tests, includes playlist; internet required)
cmd /c "npm run test:e2e"                     # All E2E checks passed (34 checks, includes playlist + notifications; internet required, ~2 min)
cmd /c "npm run smoke:ui"                     # populated-list screenshot (temp state, port 51333)
node scripts/smoke-ui.js out.png scripts/smoke-js/empty-state.js   # empty state + logo check
node scripts/smoke-ui.js out.png scripts/smoke-js/media-modal.js   # YouTube quality picker (internet)
node scripts/smoke-ui.js out.png scripts/smoke-js/media-modal-playlist.js   # YouTube playlist modal (internet)
node scripts/smoke-ui.js out.png scripts/smoke-js/settings-toggles.js      # settings toggles incl. notifyStart
node scripts/smoke-ui.js docs/screenshot-ar.png scripts/smoke-js/language-ar.js  # switch to Arabic (RTL) + screenshot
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
# Arabic/RTL smoke: repeat with MYIDM_SMOKE_JS set to scripts\smoke-js\language-ar.js
```

Verify release hashes:

```powershell
Get-FileHash .\dist\MyIDM-Setup-1.0.0.exe -Algorithm SHA256
Get-FileHash .\dist\MyIDM-1.0.0-portable.exe -Algorithm SHA256
```

## Quick context for whoever continues

- Working folder: `C:\Users\Mohamed\Desktop\MyIDm`. Git is on branch `main`, remote `origin = https://github.com/mohamedmzd0/MDownload-Manager.git`. Latest commit: `9337605 MyIDM 1.0.0 - new logo, README, clean download folder` (user committed the logo/README/clean-folder round). **This round's changes are uncommitted**: modified `README.md`, `main.js`, `extension/{background.js,popup.js,popup.html,popup.css}`, `renderer/{index.html,app.js,style.css}`, `scripts/{e2e-api,test-media}.js`, `scripts/smoke-js/settings-toggles.js`, `src/engine/{DownloadEngine,media}.js`, `src/server/apiServer.js`, `docs/{PROJECT,STATUS}.md`; new `renderer/i18n.js`, `docs/screenshot-playlist.png`, `docs/screenshot-ar.png`, `scripts/smoke-js/{media-modal-playlist,language-ar}.js`. `dist/` and `node_modules/` are ignored. Commit message suggested in README: `MyIDM 1.0.0 - notifications, playlists, Arabic/English, smaller window`.
- Release uploads (both rebuilt this round): `dist/MyIDM-Setup-1.0.0.exe` and `dist/MyIDM-1.0.0-portable.exe` — replace the old assets on the GitHub Release and paste the SHA-256 hashes from §1.5 into the release notes.
- Run npm only via `cmd /c "npm ..."` in PowerShell.
- Kill stray test `electron.exe` processes before smoke/E2E (ports 51333/51334). The user's installed MyIDM is running from `C:\Program Files\MyIDM\MyIDM.exe` (API 51234) — never kill the installed `MyIDM.exe`; tests isolate their Electron profile via `MYIDM_STATE_DIR` and the portable build auto-picks the next free API port (51235).
- `MYIDM_SMOKE_DELAY` = delay after window ready before screenshot/smoke JS; `MYIDM_SMOKE_SETTLE` = settle time after smoke JS. `scripts/smoke-ui.js` forwards `SMOKE_DELAY` (no prefix) to `MYIDM_SMOKE_DELAY`.
- Electron 45 prints a harmless deprecation warning about deprecated `console-message` arguments in smoke mode.
- Test artifacts are written to `%TEMP%`; seeded smoke-test state never touches real user downloads. Delete `dist\MyIDM-Data` after any real portable-mode smoke run.
- After changing anything in `src/`, `renderer/`, `extension/`, `assets/` or `main.js`, rebuild with `cmd /c "npm run dist"` so `dist/` matches the source.
- Logo changes: edit/replace `docs/brand/logo-source.jpg` → `node_modules\electron\dist\electron.exe scripts\prepare-logo.js` → `node scripts/make-icon.js` (or `cmd /c "npm run icon"` for the last step only) → rebuild.
