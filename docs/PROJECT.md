# MyIDM — Project Documentation

## 1. Goal

Build a complete IDM-like Windows download manager as a standalone Electron app:

- Fast **multi-connection** downloads (parallel byte-range segments that split dynamically).
- **Pause & resume**, including across app restarts, with integrity guarantees.
- **Queueing** with a configurable number of simultaneous downloads and a global **speed limit**.
- Live **speed, progress, ETA** and per-status views (All / Downloading / Queued & Paused / Completed / Failed / Media).
- **Browser integration** for Chrome and Edge (download takeover, right-click menu, media sniffing).
- **Media downloads** from YouTube, Facebook, Instagram, TikTok, X, Vimeo and other yt-dlp–supported sites, with a **quality picker** and FFmpeg merge / MP3 extraction.
- **YouTube / media playlists** expanded into one media task per video, saved in a playlist folder.
- **Start & completion notifications** (Windows notifications, toggled in Settings; clicking one brings MyIDM to the front).
- **English and Arabic** interface (live switch in Settings, Arabic uses a right-to-left layout; the browser extension follows the app language).
- A **compact default window** (1008×656, minimum 860×540 — 20% smaller than the previous 1260×820).
- Deliverable as a **portable `.exe`** and an **NSIS installer**.

## 2. Technology choices

| Area | Choice | Why |
|---|---|---|
| Shell | Electron 45 (Windows x64) | Only full desktop UI runtime available in the environment (no .NET/Go/Rust/Python toolchain) |
| Download engine | Pure Node.js (`http`, `https`, `fs`, `child_process`) | Zero runtime dependencies, full control over sockets and Range requests |
| UI | Vanilla HTML/CSS/JS, no bundler | Small, no build step, fast startup |
| Media | Bundled `yt-dlp.exe` + FFmpeg found on the system | yt-dlp is the de-facto extractor; FFmpeg merges video+audio and creates MP3 |
| Browser integration | MV3 extension + localhost HTTP API | No native messaging host registration required; works in Chrome and Edge |
| Packaging | electron-builder (portable + NSIS) | Produces a single-file portable exe and a standard installer |

Development environment notes:
- npm must be run through `cmd /c "npm ..."` because PowerShell's execution policy blocks `npm.ps1`.
- Electron's postinstall binary download was skipped by npm 11's script policy; fixed once with `node node_modules/electron/install.js`.
- yt-dlp needs a JavaScript runtime for some YouTube formats. MyIDM passes `--js-runtimes node:<path>` when Node is on `PATH`, or `deno:<path>` if `bin/deno.exe` exists. This was verified against YouTube metadata (61 formats, up to 2160p).

## 3. Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ Electron main process (main.js)                                             │
│                                                                             │
│  BrowserWindow (renderer/)  ◄── engine:update every 400 ms ──┐              │
│  IPC handlers ◄──► preload.js (window.myidm)                 │              │
│  Tray · Clipboard monitor · Notifications · Dialogs          │              │
│                                                              │              │
│  DownloadEngine (src/engine/DownloadEngine.js) ──────────────┘              │
│    ├─ HttpDownload  ──► http.js (probe, redirects, Range) + SpeedLimiter    │
│    ├─ MediaTask     ──► media.js ──► yt-dlp.exe ──► ffmpeg (optional)       │
│    └─ state.json (atomic write, debounced)                                  │
│                                                                             │
│  API server (src/server/apiServer.js) on 127.0.0.1:51234…                   │
└───────────────────────────────▲─────────────────────────────────────────────┘
                                │ HTTP (localhost, CORS = extension origins)
          ┌─────────────────────┴─────────────────────┐
          │  Chrome / Edge extension (extension/)     │
          │  background.js: takeover, menu, sniffing  │
          │  popup.js: quality picker, media list     │
          └───────────────────────────────────────────┘
```

The engine and API server are plain Node modules with no Electron imports, so they can be tested headlessly (`scripts/test-engine.js`, `scripts/test-media.js`).

## 4. Components

### 4.1 Main process — `main.js`

- **Data folder resolution (before the single-instance lock, which lives under userData):**
  - Portable build (`PORTABLE_EXECUTABLE_DIR` set by the electron-builder portable stub): userData becomes `<exe folder>\MyIDM-Data` (created if needed) → truly portable settings, task list, extension copy and cache. If the folder cannot be created (read-only location, e.g. `C:\Program Files`), it falls back to `%APPDATA%\MyIDM`.
  - Test runs (`MYIDM_STATE_DIR` set, non-portable): userData becomes that folder, so the Electron lock/cache never collides with an installed, running MyIDM. `MYIDM_STATE_DIR` also overrides the engine state folder.
  - Otherwise: `%APPDATA%\MyIDM`.
- Single-instance lock; a second launch focuses the existing window.
- Frameless window (`titleBarStyle: 'hidden'` + `titleBarOverlay`) **1008×656, min 860×540** (20% smaller than the earlier 1260×820 / min 980×640), dark background.
- **`--hidden` start:** when launched with `--hidden` (the Windows startup entry does this), the window is created but not shown; the app lives in the tray and the API server still starts. The portable stub forwards arguments (`StdUtils.GetAllParameters` → `ExecWait … $R0`), so `MyIDM-1.0.0-portable.exe --hidden` works too.
- **Start with Windows:** `applyLaunchAtLogin(enabled)` calls `app.setLoginItemSettings({openAtLogin, path, args: ['--hidden']})` with `path = PORTABLE_EXECUTABLE_FILE || process.execPath` (packaged builds only; no-op in dev). The registry entry is `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\com.myidm.app = "<exe>" --hidden`. It is applied when the `launchAtLogin` setting changes and re-applied at startup when enabled (keeps the path correct if the portable exe moved; skipped with `MYIDM_STATE_DIR`).
- Resolves bundled resources in dev (`__dirname/bin`, `__dirname/extension`) and packaged modes (`process.resourcesPath/bin` for yt-dlp). In packaged builds `syncBundledExtension()` copies `resources/extension` to `<userData>\extension` (comparing file contents, so app updates refresh it), because the portable exe unpacks resources into a temp folder that is deleted on exit — installed: `%APPDATA%\MyIDM\extension`; portable: `<exe folder>\MyIDM-Data\extension`. The Settings page's "Open folder" / "Copy path" buttons point to that stable folder.
- **IPC handlers**:

| Channel | Purpose |
|---|---|
| `engine:snapshot` | Full snapshot + app info (port, tools, extension folder) |
| `app:info` | App/version/paths/tool status |
| `engine:isMediaUrl` | Whether a URL belongs to a known media site |
| `engine:add` | Add a direct HTTP download |
| `media:info` | Fetch media metadata + quality options (single video or playlist info) |
| `media:add` | Add a media download task (single video, or expand a playlist into one task per video) |
| `engine:pause`, `engine:resume`, `engine:pauseAll`, `engine:resumeAll` | Task control |
| `engine:remove` (`{id, deleteFile}`), `engine:clearCompleted` | Remove tasks / delete files |
| `settings:get`, `settings:set` | Read/update settings |
| `dialog:chooseDir`, `dialog:chooseFile` | Native dialogs |
| `shell:openFile`, `shell:showInFolder`, `shell:openPath` | Open files/folders |
| `app:openExtensionFolder`, `app:copyText`, `app:openExternal`, `app:notify` | Misc helpers |

- **Push updates**: every 400 ms a snapshot is sent to the renderer.
- **Notifications**: `notifyTaskChanges(items)` is the single place that detects status changes. It runs immediately from `engine.on('change')` (so fast downloads notify right away and completion is never missed between UI ticks) and again from the 400 ms snapshot loop. A `Download started` notification fires once per task on its first transition to `downloading` (tracked in `startedNotified`; if `notifyOnStart` is off nothing is shown); tasks restored from `state.json` are pre-added to `startedNotified` (`restoredIds`) so auto-resumed downloads don't notify, and pause/resume doesn't notify again because the id stays in the set. `Download complete` fires on a non-`completed` → `completed` transition (if `notifyOnComplete` is on); `prevStatuses` is initialized from restored tasks so already-completed entries don't re-notify at launch. Titles/bodies switch to Arabic (`بدأ التنزيل` / `اكتمل التنزيل`) when `settings.language === 'ar'`.
- **Native toast gating & identity fix**: `showNotification(title, body)` always logs `notification: <title> — <body>` (tests assert these lines) and calls `popupNotification()` only when `nativeNotificationsEnabled()` — i.e. `app.isPackaged && process.env.MYIDM_SMOKE !== '1' && !process.env.MYIDM_STATE_DIR`. This prevents dev/test runs from firing Windows toasts attributed to Electron (which opened Electron's default welcome window when clicked). `popupNotification()` attaches the MyIDM `icon.ico` and a `click` handler that calls `showMainWindow()` (restore + show + focus), and keeps each shown notification in `liveNotifications` until `click`/`close`/`failed` so Electron does not garbage-collect the object (which would silently drop the click handler); clicking a real notification therefore focuses MyIDM. The tray-hide hint and the `app:notify` IPC use the same helper and are localized.
- **Tray**: Open, Add new download, Pause all, Resume all, Exit; labels, tooltip and the tray-hide hint are localized (English / Arabic) and `createTray()` destroys any previous tray before rebuilding, so changing the language in Settings (`settings:set`) swaps the tray menu immediately. **"Minimize to tray on close" is on by default** (also for users upgrading from v1: state format v2 migrates the old default `false` to `true` once). Clicking the window's X hides it to the tray and the first time (packaged non-test builds) shows a "MyIDM is still running" notification explaining that downloads continue and how to exit. Turning the setting off makes X quit the app (via `window-all-closed` → `before-quit` shutdown).
- **Clipboard monitor**: every 900 ms checks for a new single-token `http(s)` URL and offers "Link copied → Download" in the UI.
- **Shutdown**: `before-quit` intercepts once, calls `engine.shutdown()` (pauses active tasks and saves them as `queued` so they auto-resume on the next launch), closes the API server, destroys the tray, then quits (with a 2.5 s safety exit).
- **Smoke-test hooks** (env vars): `MYIDM_SMOKE=1`, `MYIDM_SMOKE_OUT`, `MYIDM_SMOKE_DELAY`, `MYIDM_STATE_DIR`, `MYIDM_SMOKE_JS` (path to a script executed in the renderer via `executeJavaScript` before capture — used to open modals/settings and return diagnostics), `MYIDM_SMOKE_SETTLE` (extra ms to wait before capture). The app captures a PNG via `capturePage()`, then quits.

### 4.2 Preload — `preload.js`

Exposes `window.myidm` through `contextBridge` (context isolation on, node integration off): `snapshot`, `appInfo`, `isMediaUrl`, `addDownload`, `mediaInfo`, `addMedia`, `pause`, `resume`, `pauseAll`, `resumeAll`, `remove`, `clearCompleted`, `setSettings`, `chooseDir`, `chooseFile`, `openFile`, `showInFolder`, `openPath`, `openExtensionFolder`, `copyText`, `openExternal`, and event subscriptions `onUpdate`, `onClipboardUrl`, `onOpenAdd`.

### 4.3 Download engine

#### `DownloadEngine.js`

- Owns the task map (`Map<id, HttpDownload|MediaTask>`), settings, `SpeedLimiter`, and the total speed.
- **Settings** (see the table in [DEVELOPMENT.md](DEVELOPMENT.md)). Saved settings win over constructor defaults on later runs; `defaultSettings()` lists all keys and `_normalizeSettings()` clamps ranges.
- **`addUrl(url, opts)`**: validates the URL, picks `media` vs `http`, resolves the save folder via `_resolveDir(opts.dir || settings.downloadDir)` — creates it with `mkdir` when missing and throws `Cannot save to "<dir>": …` if it cannot be created or is an existing file (no silent fallback to the default folder) — dedupes against active/paused tasks with the same URL (returns `{task, existing:true}`), creates the task, and schedules `pump()`.
- **File-name reservations**: `ctx.isReserved / reservePath / releasePath` manage a `Set` of resolved (case-folded on Windows/macOS) paths claimed by HTTP tasks whose name is fixed but whose `.part` file does not exist yet. Restored unfinished HTTP tasks are reserved on load, a new name is reserved when probing finishes, and it is released on completion (`_finalize`) or removal. This prevents two concurrent downloads with the same file name from picking the same target.
- **`addPlaylist(url, {info, option, dir})`**: expands a playlist info object (from `fetchMediaInfo`, `info.isPlaylist`) into one `'media'` task per entry via `addUrl(entry.url, {kind:'media', dir, option, info: <pre-fetched entry info>, ...})`. All tasks go into `<dir>/<sanitize(title)> [<sanitize(id)>]` (created by `_resolveDir`, title capped at 80 chars, id at 48). The chosen option (or `info.options[0]` when none is supplied) is normalized to `{id, label, height, audioOnly, selector}`. Entry info (`id/title/uploader/thumbnail/duration/webpageUrl/options:[option]`) is pre-fetched from the flat playlist listing, so `MediaTask` skips its per-video metadata probe and downloads each entry as a single video (`--no-playlist`). Existing active/paused tasks with the same entry URL are deduplicated by `addUrl`. Returns `{tasks, dir, existing, existingCount, addedCount}` (`existing` is true when every entry was already in the list). Throws when the playlist has no downloadable entries.
- **Defaults** (`defaultSettings()`): `maxConcurrent 3`, `connections 8`, `speedLimitKB 0`, `autoStart true`, `clipboardWatch true`, `notifyOnStart true`, `notifyOnComplete true`, `minimizeToTray true`, `launchAtLogin false`, `language 'en'`, `port 51234`. `_normalizeSettings()` forces `language` to `'en'` or `'ar'` (default `'en'`).
- **Queue / `pump()`**: active = `probing` + `downloading`; fills free slots (`maxConcurrent`) with the oldest `queued` tasks by `addedAt`. Called on every task change and settings update.
- **`_tick()` (every 500 ms)**: computes per-task speed with an EMA (`prev*0.55 + inst*0.45`) and ETA from remaining bytes, sums `totalSpeed`, schedules a periodic save while active.
- **Persistence**: `state.json` (`{version: 2, savedAt, settings, tasks}`), written via temp file + rename (fallback direct write), debounced (250 ms on task changes, 2 s while active) with rescheduling so an earlier save is never pushed back. On load, v1 states are migrated once (`minimizeToTray: false` was the old default and becomes `true`; later explicit `false` is kept), and interrupted `downloading`/`probing` tasks become `queued` (if `autoStart`) or `paused`.
- **Statuses**: `probing`, `downloading`, `queued`, `paused`, `completed`, `error`.
- **`getSnapshot()`**: items sorted newest-first with `queuePos` for queued tasks, plus `totalSpeed`, `activeCount`, `queueCount`, `settings`.

#### `HttpDownload.js`

- **Probe** (once per task): `probe()` sends `Range: bytes=0-0`, follows redirects, retries without Range on 400/416/501, and extracts final URL, size, MIME, Range support, and filename (`Content-Disposition` preferred, then URL path).
- **Segmentation**: splits files ≥ 512 KB into up to `connections` contiguous segments (each ≥ 256 KB; smaller files use one stream). Segments are `{start, end, done}` and written in place into `<dir>\.myidm-tmp\<file>.part` with positional `fd.write` calls, so parallel writes never collide. The hidden `.myidm-tmp` folder keeps partial data out of the user's download folder while keeping it on the same volume (instant final rename).
- **Resume**: `.part` + segment progress are persisted; on resume the file descriptor and segment list are reused and only missing byte ranges are requested (`Range: bytes=from-end`, `accept-encoding: identity`). A `206` with a mismatched start offset or total size is treated as a fatal "file changed" error. **Integrity check:** before resuming, the actual `.part` size is compared with `_maxWritten()` (the highest offset any segment claims to have written). If the `.part` file is missing or shorter than that (deleted by a cleanup tool, manual truncation, …), the segment list is discarded, the file is truncated to 0 and the download restarts cleanly instead of leaving zero-filled holes in the finished file. **Legacy layout:** tasks saved by v1.0.0 kept the `.part` next to the final file (`<file>.part`). On load, a restored `partPath` that differs from the new hidden location is remembered as `_legacyPartPath`; the next start moves that file into `.myidm-tmp` before resuming (or discards it if a new-layout `.part` already exists).
- **Dynamic splitting**: when one segment finishes, it asks the largest remaining segment to split cooperatively (`splitRequested`); the owning loop cuts its remaining range in half and launches a new loop, keeping the connection count near the configured maximum until the tail.
- **Servers without Range support**: detected at probe (`resumable=false`) and downloaded as a single clean stream from byte 0; resuming restarts from the beginning (shown in the UI as "will restart on resume"). If a server unexpectedly answers `200` to a ranged request, the task fails with a clear restart message and marks itself non-resumable.
- **Retries**: up to 8 per segment with linear backoff (1 s × attempt, capped at 4 s); 4xx (except 408/429) are treated as fatal. `416` and size mismatches produce specific errors.
- **Name selection**: after probing, `uniquePath(dir, name, isTaken)` picks the first name that neither exists on disk (file, legacy `<file>.part` or hidden `.myidm-tmp\<file>.part`) nor is reserved by another task, then reserves it. **Finalize**: renames the `.part` from the hidden temp folder to the final name in the download folder (adding ` (1)`, ` (2)`… if the target appeared meanwhile, also skipping names reserved by other tasks or their `.part` files), falling back to copy + delete; releases the reservation and removes `.myidm-tmp` if it is now empty.
- **Headers**: default Chrome-like User-Agent, optional `referer` (page URL), custom `cookie`/headers from the API/advanced dialog.
- **Pause/remove**: aborts all controllers and destroys responses, awaits loop termination, closes the descriptor; `remove(deleteFile)` deletes the `.part` (new or legacy location), the final file when asked, and removes `.myidm-tmp` when empty.
- **`toPublic()`** adds `connections`, `activeConnections`, `resumable`, `mime`, `queuePos`. Before a file name is known (or if probing failed) the row name falls back to the URL's file name for `error` tasks and to "Analyzing…" otherwise.

#### `http.js`

`DEFAULT_UA`, `sleep`, `sanitizeFilename` (strips control/invalid chars, reserved device names, length ≤ 160), `parseContentDisposition` (RFC 5987 `filename*` + latin1→utf8 fix), `filenameFromUrl`, `uniquePath(dir, fileName, isTaken?)` (skips existing files, legacy `.part` files, hidden-temp `.part` files and optional predicate matches), `rawRequest`, `requestFollowing` (up to 10 redirects), `parseContentRange`, `probe`, `normalizeHeaders`.

**Hidden temporary workspace (`TMP_DIR_NAME = '.myidm-tmp'`)** — helpers shared by HTTP and media downloads:

- `tmpDirFor(dir)` → `<dir>\.myidm-tmp`, `partPathFor(dir, fileName)` → `<dir>\.myidm-tmp\<fileName>.part`, `mediaTmpDirFor(dir, taskId)` (in `media.js`) → `<dir>\.myidm-tmp\<taskId>`.
- `ensureTmpDir(dir)` creates the folder and calls `attrib +h <dir>` once per process on Windows (`hideOnWindows`) so Explorer hides it; hiding is best-effort and never fails a download.
- `cleanupTmpDir(dir)` removes `.myidm-tmp` only when it is empty (ignores errors).
- All in-progress data lives there: HTTP `.part` files and yt-dlp fragments / partial files / merge intermediates. Finished files are moved to the download folder root, so the user's folder only ever shows finished files (plus the hidden folder while something is still downloading or paused).

#### `SpeedLimiter.js`

Shared leaky-bucket limiter used by each `HttpDownload` chunk before writing: `acquire(bytes)` reserves a time slot and waits until it is allowed, so the cap applies to the sum of all downloads. `setLimit(bytesPerSec)` (0 = disabled) takes effect immediately, including for downloads already running.

#### `media.js`

- **`MEDIA_HOST_PATTERNS` / `isMediaUrl`**: YouTube, youtu.be, Facebook, fb.watch, fb.com, Instagram, TikTok, Twitter, X, Vimeo, Dailymotion, Twitch, SoundCloud, Bilibili, Reddit, Pinterest, LinkedIn, Snapchat, Rumble, Streamable, VK, OK.ru, Bandcamp. Kept in sync with the extension's `api.js`.
- **`isPlaylistUrl`**: YouTube / youtu.be with a `list` query param or a `/playlist` path, SoundCloud `/sets/`, or any other URL with a `list` query param (generic fallback).
- **`resolveTools({binDir, ffmpegPath, mediaCookiesBrowser})`** → `{ytdlp, ffmpeg, deno, node, cookies}`: bundled `bin/yt-dlp.exe` (falls back to PATH), FFmpeg from explicit path → `where ffmpeg` → WinGet Links, optional `bin/deno.exe`, Node from PATH.
- **`ytDlpBaseArgs`**: adds `--js-runtimes node:<path>` (or deno) if the yt-dlp build supports it (checked once via `--help`), and `--cookies-from-browser` when configured.
- **`fetchMediaInfo` / `summarizeInfo`**: runs `yt-dlp -J --flat-playlist --playlist-end 200` (no `--no-playlist`). For single videos yt-dlp still returns the full format list (`_type: "video"`); for playlists it returns a fast flat listing (`_type: "playlist"`, entry URLs like `https://www.youtube.com/watch?v=<id>`). Single-video summary: `{id, title, uploader, duration, thumbnail, webpageUrl, extractor, isLive, isPlaylist: false, options}`. Playlist summary (`isPlaylistData`: `_type` is `playlist`/`multi_video` with `entries`): `{id, title, uploader, duration (sum of entries), thumbnail (playlist thumb or first entry), webpageUrl, extractor, isLive: false, isPlaylist: true, videoCount, totalCount (playlist_count if larger), entries: [{id, url, title, duration, uploader, thumbnail}], options: buildPlaylistOptions(tools)}`. `normalizeEntry` keeps full entry URLs (or builds a YouTube watch URL from the id) and thumbnails (`thumbnail`/last of `thumbnails`, else `i.ytimg.com/vi/<id>/hqdefault.jpg`). `MAX_PLAYLIST_ENTRIES = 200`.
- **`buildOptions`**: `Best quality (video + audio)` + up to 8 heights (`2160p (4K)`, `1440p (2K)`, `1080p (Full HD)`, `720p (HD)`, …) + `Audio only — MP3`. Selectors prefer MP4 video + M4A audio when FFmpeg is available; without FFmpeg only single-file formats are used and audio keeps its original format.
- **`buildPlaylistOptions`**: generic options for a whole playlist (flat entries have no per-video format list): `best`, `2160p/1440p/1080p/720p/480p/360p/240p/144p`, `audio-mp3`, using the same selector templates as `buildOptions` and `size: null` (the modal shows labels without "~size").
- **`approxSize`**: estimates each option's size from the format list the way the selectors choose: at the highest resolution with known sizes, prefer a video-only stream (MP4 first, largest) + best M4A audio; fall back to a progressive file; audio-only uses the best M4A audio. Returns `null` when no size is known (the UI then omits "~size"). Example (Big Buck Bunny 4K): Best ≈ 698 MB, 1440p ≈ 340 MB, 1080p ≈ 298 MB, 720p ≈ 182 MB, 360p ≈ 48.3 MB, MP3 ≈ 29.3 MB.
- **`buildDownloadArgs`**: `--newline --no-playlist --no-warnings --continue --no-mtime --concurrent-fragments 4 --socket-timeout 30 --retries 10 --fragment-retries 10`, a `--progress-template` emitting `MYIDM_PROG <downloaded> <total> <total_estimate> <speed> <eta>`, `--print after_move:MYIDM_FILE <filepath>`, `--paths home:<dir>`, `--paths temp:<dir>\.myidm-tmp\<task id>`, a **relative** `-o <base>.%(ext)s` (resolved against `home` for the finished file), `-f <selector>`, `--merge-output-format mp4` or `-x --audio-format mp3`, `--ffmpeg-location`. yt-dlp writes fragments/`.part`/merge intermediates into the hidden temp folder and moves only the finished file into the download folder (verified with the bundled yt-dlp: `temp/sample-5s.mp4.part` while downloading → `home/sample-5s.mp4` at the end).
- **`cleanYtError` / `augmentError`**: pick the real `ERROR:` line and append a hints for "Sign in to confirm you're not a bot" (enable browser cookies). **`killTree`**: `taskkill /T /F` on Windows.

#### `MediaTask.js`

- Lifecycle: `probing` (metadata if unknown) → `downloading` → `completed` / `error`; `pause()` kills the yt-dlp process tree and waits for the run to settle; resuming re-runs yt-dlp with `--continue`, which picks up `.part` files from the task's hidden temp folder (kept on pause).
- Output naming: `<sanitized title> [<media id>].<ext>` with collision counter, `%` escaped for yt-dlp templates.
- Temp files: before spawning, `ensureTmpDir(dir)` hides `<dir>\.myidm-tmp` and `<dir>\.myidm-tmp\<task id>` is created for this task. On success `_cleanupTmp(true)` deletes the task folder and `.myidm-tmp` if empty; `remove()` always deletes the task folder; a `finally` block removes the task folder if empty when the task ends in `error`. On a failed download the partial data stays hidden for the next retry.
- Progress: parses `MYIDM_PROG` lines, detects a new phase when the byte counter restarts (video then audio), accumulates completed phases into `downloaded`/`size`, and exposes a human `phase` ("Downloading…", "Merging video and audio…", "Converting audio to MP3…", "Processing…"). `[download] Destination`, `[Merger] Merging formats into` and `[ExtractAudio] Destination` paths that point inside `.myidm-tmp` are ignored so `filePath` keeps pointing at the final output.
- Completion: prefers the `MYIDM_FILE` path (printed after the move, so it is in the download folder); falls back to scanning the download folder for files starting with the base name and excluding `.part/.ytdl/.temp/.tmp`. Stats the file, marks completed and cleans the temp folder.
- Errors: takes the last `ERROR:` line from stderr or stdout, passed through `augmentError`; missing yt-dlp binary gives "yt-dlp was not found on this system".
- Persistence: saves title/uploader/thumbnail/duration/option/formatLabel/probed/baseName/info so a probed task restores without re-fetching metadata.

### 4.4 Local API — `src/server/apiServer.js`

- HTTP server bound to **127.0.0.1** only. Tries `port … port+11` on `EADDRINUSE`/`EACCES` and persists the actual port back to settings.
- **CORS**: only requests with no `Origin` (curl/native) or `chrome-extension://`, `moz-extension://`, `edge-extension://`, `safari-web-extension://` origins are accepted; others get `403`. Handles `OPTIONS` preflight and `Access-Control-Allow-Private-Network: true`.
- Request bodies are JSON, capped at 2 MB.
- Endpoints:

| Method | Path | Body | Result |
|---|---|---|---|
| GET | `/ping` | — | `{ok, app:'MyIDM', version, port, active, language}` (`language` is `'en'` or `'ar'`, used by the extension to follow the desktop language) |
| GET | `/list` | — | `{ok, totalSpeed, items:[{id, kind, url, fileName, size, downloaded, status, speed, eta, error}]}` |
| POST | `/media/info` | `{url}` | `{ok, info}` (same shape as `media:info`; playlists include `isPlaylist:true, videoCount, totalCount, entries`) |
| POST | `/download` | `{url, fileName?, referer?/pageUrl?, userAgent?, cookie?, option?{id,label,height,audioOnly,selector}, title?, uploader?, thumbnail?, duration?, forceMedia?, dir?}` | `{ok, id, kind, existing, fileName}`; for playlist URLs `{ok, id, kind:'media', existing, playlist:true, count, existingCount, fileName: <playlist title>}` |
| POST | `/pause` | `{id}` | `{ok}` |
| POST | `/resume` | `{id}` | `{ok}` |

`forceMedia: true` routes a URL through the media (yt-dlp) path regardless of host — used by the extension for sniffed HLS/DASH streams. **Playlist URLs** (`media.isMediaUrl(url) && media.isPlaylistUrl(url)`): `/download` calls `engine.fetchMediaInfo(url)`; when the result has `isPlaylist`, it calls `engine.addPlaylist(url, {info, option, dir})` and returns the playlist response above (`id` = first task id, `count` = number of videos listed, `existingCount` = videos already active/paused, `existing` = all already present). If yt-dlp instead reports a single video (e.g. a watch URL whose list cannot be loaded) the fetched info/options/title are filled into the normal single-video `addUrl` path; if the info fetch fails the request falls through to normal handling. Errors return `{ok:false, error}` with HTTP 400/403/404/500.

### 4.5 Renderer — `renderer/`

- **`index.html`**: inline SVG symbol sprite, titlebar (**new logo** — `<img src="../assets/icon.png">` 28 px, the purple folder with green lightning bolt + check mark — and the total speed pill), sidebar (New Download, 7 nav views with counts, total speed card, API hint, **"Created by Mohamed Abdelaziz"** credit — the name is a larger, bold `a.credit-link` to `https://mohamed-eldeeb.web.app` that opens in the default browser via `setWindowOpenHandler` → `shell.openExternal`, also used in the empty state and the About card), topbar (title, search, Resume all / Pause all / Clear completed), downloads list header + rows container + empty state (same logo at 72 px + the credit), settings grid (4 cards: Downloads, Browser Integration, Media, About with the **Language** selector and a "Created by" link line), three modals (Add URL, Media quality picker, Confirm; the media modal has a `#media-playlist` preview box under the header), toast container. Static strings carry `data-i18n`, `data-i18n-html`, `data-i18n-placeholder` or `data-i18n-title` attributes; `i18n.js` is loaded before `app.js`. The About card contains `<select id="set-language" data-setting="language">` with **English** / **العربية**. The Downloads card has toggles for auto-start, clipboard monitoring, **start notifications** (`set-notify-start` / `data-setting="notifyOnStart"`), completion notifications, minimize to tray and **Start MyIDM with Windows** (`data-setting="launchAtLogin"`). CSP allows only self scripts, https/http/data images, and localhost `connect-src` (for the "Test connection" button).
- **`i18n.js`** (new classic script, before `app.js`): exposes `window.MyIDMI18n` = `{t, setLang, getLang, applyStatic, normalize, languages: ['en','ar']}` with English and Arabic dictionaries (~206 keys each, validated no missing keys/translations). `t(key, vars)` replaces `{name}` placeholders and falls back to English then the key; `normalize()` maps any `ar*` to `ar`, everything else to `en`; `applyStatic()` fills all `data-i18n*` elements, sets `<html lang>` and `dir="rtl"` for Arabic (otherwise `ltr`).
- **`style.css`**: dark theme via CSS variables, custom scrollbars, rows with status-based colors (blue downloading, green completed, red error, gray paused), indeterminate animated bar for unknown sizes, file-type icon gradient badges, toggle switches, modals with backdrop blur, toasts, playlist preview list (`.media-playlist`, `.media-playlist-item`, `.media-playlist-num/.media-playlist-name/.media-playlist-dur`, `.media-playlist-more`), responsive breakpoints at 1180/1120/1020 px. A `[dir='rtl']` block at the end mirrors the layout: sidebar border moves to the left, nav item text aligns right, search icon/padding flip, status/tool/playlist numeric columns align to the left, toasts move to the lower-left with a right accent border, toggle knobs translate the other way, and the titlebar stays LTR while speed/size/ETA/URL values keep `direction: ltr`.
- **`app.js`**:
  - **State & patching**: `applySnapshot()` updates counts, header stats, applies the snapshot's `settings.language` through `applyLanguage()`, and patches rows in place keyed by task id (rows are created once and updated, order synced via `insertBefore`), so live progress doesn't flicker. All visible strings use `t(...)`; `translatePhase()` maps the engine's English media phases (`Starting download…`, `Downloading…`, `Merging video and audio…`, `Converting audio to MP3…`, `Processing…`) to translated keys, falling back to the original text. `formatSpeed`, `formatEta` and `formatDate` are localized (`ar`/`en`).
  - **Language switching**: changing `#set-language` calls `api.setSettings({language})`, then `applyLanguage(next.language)` (state, `setLang`, `applyStatic`, rebuild rows/counts/header and re-run `setView(state.view)`) before showing the translated "Settings saved" toast; `populateSettingsForm()` sets the select to the saved language. The change persists in `state.json` via the engine.
  - **Views**: `all`, `downloading`, `queued`, `completed`, `failed`, `media`, `settings`, each with its own translated empty-state copy; client-side search across file name, URL and title.
  - **Row actions**: pause/resume/retry, open file, show in folder, remove (completed rows open a 3-way confirm: Cancel / Remove from list / Delete file; others confirm with "partial data will be deleted"); tooltips and dialogs are translated.
  - **Add flow**: validates URL, asks main via `isMediaUrl`; media sites open the quality modal, others call `addDownload` with save dir, optional file name/referer/cookie/connections.
  - **Media flow**: `mediaInfo(url)` with loading spinner and error box, thumbnail (hidden on error), title/meta/URL, quality `<select>` with estimated sizes, save dir, note about FFmpeg availability, then `addMedia`. For playlists (`info.isPlaylist`): meta reads `Playlist • N videos [• M total] [• duration total]`, `#media-playlist` lists the first 5 entries (number, title, duration) + `… and N more videos`, the note explains the playlist folder and that every video is a separate row, the submit label becomes `Download all (N)`, and a successful `addMedia` shows the toast `Queued N videos from “title” — quality` (or `Queued X of N …` when some were already in the list, or "That playlist is already in your download list."). All of these strings are translated, including singular/plural helpers (`videoCountLabel`, `moreVideosLabel`, `countPhrase`).
  - **Settings**: `[data-setting]` inputs save on `change` and toast; `populateSettingsForm()` binds `notifyOnStart` to `set-notify-start`, `notifyOnComplete` to `set-notify` and `language` to `set-language`; dir picker, FFmpeg picker, open extension folder / copy path, "Test connection" pings `/ping` on the active port (2.5 s timeout), tool status lines (yt-dlp bundled/version, FFmpeg path, JS runtime), about card.
  - **Clipboard toast**: "Link copied: …" with a primary Download action that starts the add flow (media or direct).
  - **Global**: Escape closes the topmost modal; toast stack capped at 4; double-click row opens completed files or resumes paused/failed ones.

### 4.6 Browser extension — `extension/` (MV3)

- **`manifest.json`**: MV3, permissions `downloads`, `storage`, `contextMenus`, `notifications`, `webRequest`, `tabs`, host permission `<all_urls>`, service worker `background.js`, action popup.
- **`api.js`** (shared global `MyIDM`): port list 51234–51245, media-host list, `findServer()` (cached port in `chrome.storage.local`, falls back to parallel `/ping` scan of all ports), `apiPost`, `download`, `mediaInfo`, per-tab media list in `chrome.storage.session` with action badge count, byte/duration formatters, `prettyNameFromUrl`.
- **`background.js`**:
  - **Localization**: `BG_DICTS` (English/Arabic) + `bt(key, vars)` + `setBgLang(lang)`; `uiLang` is loaded from `chrome.storage.local.myidm_lang`, refreshed from `/ping.language` before downloads, and persisted when the popup sends `myidm:setLang`. Context-menu titles and added/exists/invalid-link notifications use `bt(...)`, and `setupContextMenus()` is re-run when the language changes.
  - Context menus: "Download with MyIDM" (link/image/video/audio) and "Download this page with MyIDM" (Arabic: `تنزيل باستخدام MyIDM` / `تنزيل هذه الصفحة باستخدام MyIDM`); sends the tab URL as `referer`.
  - **Download takeover**: on `chrome.downloads.onCreated`, skips blob/data/firefox-only URLs, own extension downloads `.crdownload/.tmp`, and duplicates within 6 s; only intercepts if `/ping` succeeds; POSTs `/download`, then cancels and erases the browser download (erase retried on `onChanged` interrupted).
  - **Media sniffing**: clears a tab's list on `main_frame` navigation; on `onHeadersReceived` classifies HLS (`.m3u8`/mpegurl), DASH (`.mpd`/dash+xml), audio, video by content-type/URL; ignores segments, images/text/fonts, files < 150 KB; stores up to 12 entries per tab (url, kind, contentType, size, time, pageUrl).
  - Notifications for added/failed downloads; removes session data on tab close.
- **`popup.html / popup.css / popup.js`**:
  - **Localization**: static elements carry `data-i18n` keys; `POPUP_DICTS` (English/Arabic) + `pt(key, vars)` + `applyPopupLang(lang)` set `<html lang>` and `dir="rtl"` for Arabic. On open the popup uses `navigator.language`, then when `/ping` returns `language` it switches to the desktop app's language and sends `myidm:setLang` to the background (which stores it and updates the context menus). Status, headings, quality label, buttons, sniffed-media kinds, done messages and playlist counts are all translated (`countPhrase` handles `N videos` / `X of N videos`). `[dir='rtl'] .status` flips the header alignment and URLs stay LTR.
  - Header connection status; offline banner with retry.
  - For known media pages: calls `/media/info`, shows title/meta (playlists show `Playlist • N videos • total` and the button reads "Download playlist (N)"), quality `<select>`, "Download with MyIDM" → sends option/title/uploader/thumbnail/duration. Playlist URLs go through `/download`'s playlist expansion and report `Queued N videos from “title” (quality)` (or "already in your MyIDM download list").
  - For other pages: lists sniffed media with kind/size/content-type and per-item Download (`forceMedia: true` for streams, nice file name for direct files, referer = tab URL); "Send this page link to MyIDM" button.
  - Footer checkbox "Take over browser downloads" persisted in `chrome.storage.local` (`intercept`, default true).

### 4.7 Scripts

| Script | What it does |
|---|---|
| `scripts/test-engine.js` | Headless HTTP engine suite against local test servers: (1) multi-connection download, filename, completion, byte-for-byte integrity; (2) pause mid-download then resume; (3) state persists across simulator restart; (4) redirect + server without Range support; (5) 404 error, queue concurrency, retry; (6) speed limiter; (7) resume after the `.part` file was deleted or truncated → content hash still matches; (8) non-existent save folder is created, a file used as a folder throws `Cannot save to …`; (9) two concurrent downloads that both advertise `duplicate.bin` are saved as `duplicate.bin` and `duplicate (1).bin` with intact, distinct content; (10) **partial files stay in the hidden `.myidm-tmp` folder** (paused `.part` is inside `.myidm-tmp`, folder has the Windows hidden (`H`) attribute via `attrib`, folder is removed after completion and the download folder root contains only the finished file), and **legacy root `.part` files migrate** into `.myidm-tmp` on resume (saved v1.0.0 `partPath`). **10 tests passing.** Uses temp dirs only. |
| `scripts/test-media.js` | (1) media info + format options on `download.samplelib.com/mp4/sample-5s.mp4`; (2) yt-dlp download with progress (2.85 MB MP4) — also asserts `--paths home:<dir>` / `--paths temp:<dir>\.myidm-tmp\<task id>`, relative `-o`, finished file directly in the download folder, no leftover partial files and the hidden temp folder removed after completion; (3) persisted media task restores; (4) **playlist info** of "How Search Works" (`PL590L5WQmH8dpP0RyH5pCfIaDEdt9nk7r`, 10 videos): `isPlaylistUrl` true/false cases, `isPlaylist:true`, `videoCount`/`entries` with full watch URLs, generic options (`best`, `2160p…144p`, `audio-mp3`), and single media still `isPlaylist:false`; (5) **playlist expansion + download**: `addPlaylist` with `autoStart:false` creates 10 paused tasks in `<base>/How Search Works [PL…]`, pre-fetched entry info attached, URLs follow playlist order, a second add is fully deduplicated (`existing`, `existingCount`, same task ids); resuming only the first task downloads it with yt-dlp into the playlist folder, finished MP4 has content and no temp/partial leftovers remain, then the rest are removed. Needs internet. **5 tests passing.** |
| `scripts/e2e-api.js` | Launches Electron against a temp state on API port 51334 and checks the real API end-to-end: CORS (extension origin allowed, web origin 403, 400 on bad input), direct download of `samplelib` MP4 via `/download`, completed-URL re-download vs. active-URL dedupe, `/media/info` for YouTube, 144p media task through `/download {forceMedia}`, file exists as MP4, FFprobe confirms video+audio streams and duration, start/completion `notification:` logs for the direct + YouTube downloads, `/pause` + `/resume` round-trip, **playlist** `/media/info` + `/download` expansion (10 tasks), duplicate-playlist dedupe, all 10 videos completed into `How Search Works [PL…]` with content, **start + completion notification logged for every playlist video**, and **download folder contains only finished files** (no `.myidm-tmp` / `.part` / `.ytdl` leftovers, finished files in the root). **34 checks passing.** |
| `scripts/smoke-ui.js` | Starts a local download server on :8123, seeds a temp state on API port 51333, launches Electron with smoke hooks, adds a 404 link, a long download (paused), a fast one, and another long one, then saves a screenshot. Optional 2nd arg = smoke JS file, 3rd arg = output PNG. Used to capture `docs/screenshot-main.png`, `docs/screenshot-media.png`, `docs/screenshot-playlist.png` and `docs/screenshot-ar.png`. |
| `scripts/smoke-js/*.js` | Renderer scripts run before the smoke screenshot: `add-modal.js` (open Add dialog + advanced options), `settings.js` (Settings page), `settings-toggles.js` (scroll to the toggles and report their state incl. `notifyStart`), `media-modal.js` (submit a YouTube URL, wait for info + thumbnail, report options; rewrites the temp save path to `Downloads\MyIDM` for the README screenshot), `media-modal-playlist.js` (same for the "How Search Works" playlist: reports title/meta/options/submit label/playlist preview rows; used for `docs/screenshot-playlist.png`), `language-ar.js` (open Settings, switch `#set-language` to `ar`, verify `lang=ar` / `dir=rtl`, translated view title, nav labels, toggle + language label, saved `settings.language` and toast; used for `docs/screenshot-ar.png`), `credit.js` (scroll to the About card and report every `a.credit-link`: text, `href=https://mohamed-eldeeb.web.app`, `target=_blank`, `rel`, and the enlarged font sizes), `tools.js` (Settings scrolled to tool status), `launch-toggle.js` (flip "Start MyIDM with Windows" and wait for the save; used to verify the HKCU Run entry), `empty-state.js` (switch to the empty media view and check the empty-state logo loads), `visibility.js` (report window focus state), `probe-add.js` (debug modal visibility). |
| `scripts/after-pack.js` | electron-builder `afterPack` hook for win32: deletes unused GPU components from the packaged app folder (`dxcompiler.dll`, `vk_swiftshader.dll`, `vk_swiftshader_icd.json`, `vulkan-1.dll`). The UI is plain DOM/CSS (no WebGPU/WebGL), and ANGLE's D3D11 files (`libEGL.dll`, `libGLESv2.dll`, `d3dcompiler_47.dll`) are kept. |
| `scripts/prepare-logo.js` | One-time logo pipeline (run with the Electron binary, `node_modules\electron\dist\electron.exe scripts\prepare-logo.js`): decodes `docs/brand/logo-source.jpg` (1254×1254) with `nativeImage`, detects the background colour from the corners and the artwork bounding box, crops a square at 86% fill, area-resamples to 512×512 (alpha-aware, premultiplied) and applies a rounded-corner transparent mask (radius 112, margin 8) → `docs/brand/logo-512.png`. |
| `scripts/make-icon.js` | Dependency-free icon generator reading the `docs/brand/logo-512.png` master (PNG decode + premultiplied area resampling + PNG-in-ICO writer) → `assets/icon.png` (512), `assets/icon.ico` (16/24/32/48/64/128/256), `extension/icons/icon{16,32,48,128}.png`. Exports `encodePNG`, `decodePNG`, `resizeRGBA`, `makeIco`, `renderIcon` (reused by `prepare-logo.js`). |

### 4.8 Icons & branding

- **Artwork:** `docs/brand/logo-source.jpg` — the original colour logo (purple 3D folder with a lime-green lightning bolt and a check mark on an off-white background). The master `docs/brand/logo-512.png` keeps the off-white background inside a rounded tile with transparent corners (avoids flood-fill leaks into the logo's white separator strip; reads well on the dark UI and the Windows taskbar). Used in the README header.
- **Generated icons:** `assets/icon.png` (512×512, also used by the titlebar at 28 px and the empty state at 72 px in the renderer), `assets/icon.ico` (multi-size PNG-in-ICO 16/24/32/48/64/128/256, window + tray + installer icon), `extension/icons/icon{16,32,48,128}.png`. All generated by `node scripts/make-icon.js` (`npm run icon`) from the master; the old inline-SVG blue→cyan mark and the old SDF icon generator were removed.
- **Regenerating after an artwork change:** replace `docs/brand/logo-source.jpg` → run `prepare-logo.js` (Electron) → run `make-icon.js` (Node) → rebuild the exes.
- **README screenshots:** `docs/screenshot-main.png` (populated list with titlebar logo + credit), `docs/screenshot-media.png` (YouTube quality picker with thumbnail), `docs/screenshot-playlist.png` ("How Search Works" playlist modal: meta, preview of the first 5 videos + "… and 5 more videos", generic quality list, "Download all (10)" button) and `docs/screenshot-ar.png` (Arabic RTL Settings page after switching the language), all captured from the real Electron app with the new logo via `scripts/smoke-ui.js`.

## 5. Key data flows

**Direct download from the UI**
`Add modal → submitAddForm → isMediaUrl? no → addDownload({url, opts}) → engine.addUrl → task (queued) → pump → probe (Range 0-0) → downloading (segments written into hidden <dir>\.myidm-tmp\<file>.part) → finalize rename into the download folder → temp folder removed when empty → completed`.

**Media download from the UI**
`Add modal → isMediaUrl? yes → media modal → media:info → yt-dlp -J --flat-playlist --playlist-end 200 → options → user picks quality → media:add → MediaTask (probing/downloading) → yt-dlp with progress template, --paths home:<dir> --paths temp:<dir>\.myidm-tmp\<task id> → [ffmpeg merge/mp3] → finished file moved to <dir> → temp folder removed → MYIDM_FILE → completed`.
If the URL came from the extension's popup / `/download` with `forceMedia`, the URL goes straight to the media path and metadata is fetched as part of the task.

**Playlist download from the UI or extension**
`Playlist URL (youtube.com/playlist?list=…, watch?v=…&list=…, soundcloud.com/…/sets/…) → isMediaUrl? yes → media modal (media:info returns isPlaylist:true, entries, generic options) → user picks quality → media:add (or POST /download) → DownloadEngine.addPlaylist: creates <save dir>/<playlist title> [<id>], adds one MediaTask per entry with pre-fetched entry info + option → pump runs them with maxConcurrent → each task downloads a single video (--no-playlist) into the playlist folder via its own hidden .myidm-tmp/<task id> → completed rows; repeated adds deduplicate active/paused tasks. The extension popup renders playlist meta + "Download playlist (N)" and displays the queued count from the API response.`

**Notifications**
`engine 'change' event + 400 ms snapshot tick → notifyTaskChanges(items) → for each item first seen as downloading and not in startedNotified (restored tasks are pre-seeded) → showNotification('Download started' / 'بدأ التنزيل', fileName/title) when notifyOnStart !== false; non-completed → completed transition (prevStatuses initialized from restored tasks) → showNotification('Download complete' / 'اكتمل التنزيل', fileName) when notifyOnComplete !== false. showNotification always logs 'notification: <title> — <body>', and only when nativeNotificationsEnabled() (packaged, not smoke, no MYIDM_STATE_DIR) creates a Notification with the MyIDM icon, keeps it referenced in liveNotifications until click/close/failed, and routes click to showMainWindow() (restore + show + focus).`

**Language switch**
`Settings → About → Language select → api.setSettings({language}) → engine.updateSettings normalizes to 'en'/'ar' and saves state.json → main.js rebuilds the tray (localized labels/tooltip) → renderer applyLanguage(): setLang + applyStatic (sets html lang/dir) + rebuild rows/counts/header/current view → toast in the new language. Extension: /ping returns settings.language → popup applyPopupLang (+ myidm:setLang to background → storage.local.myidm_lang + localized context menus). Next app launch restores language from state.json.`

**Browser download takeover**
`User clicks a link → Chrome creates download → extension background onCreated → /ping, /download on localhost → MyIDM queues task → chrome.downloads.cancel/erase`. If MyIDM is not running or rejects the request, nothing is cancelled.

**Sniffed stream**
`Page loads media → extension onHeadersReceived → tab media list + badge → popup lists items → Download → /download {url, referer, forceMedia:true} → MediaTask → yt-dlp handles HLS/DASH`.

**Shutdown / restore**
`before-quit → engine.shutdown(): pause active → save as queued → close API/tray → quit`. Next launch: tasks load as `queued` and `pump()` resumes them from the hidden `.part` files (legacy root `.part` files are moved into `.myidm-tmp` on first start).

## 6. Build & packaging

`package.json` → `build`:
- `appId com.myidm.app`, product name `MyIDM`, output `dist/`, build resources `assets/`.
- `files`: `main.js`, `preload.js`, `src/**/*`, `renderer/**/*`, `assets/**/*`, `package.json` (packed into `app.asar`, 634,338 bytes / 0.60 MB — includes `renderer/i18n.js`, the 512×512 `assets/icon.png` and multi-size `assets/icon.ico` generated from the new logo). The extension is **not** in `app.asar` — it ships once via `extraResources`.
- `extraResources`: `bin/**/*` → `resources/bin` (so packaged `main.js` finds `process.resourcesPath/bin/yt-dlp.exe`) and `extension/**/*` → `resources/extension` (copied by the app into `<userData>\extension` at startup, see §4.1).
- **Size options:** `compression: "maximum"`; `electronLanguages: ["en-US"]` (only `locales/en-US.pak` ships instead of 55 locale files, 48.8 MB unpacked); `afterPack: "scripts/after-pack.js"` removes `dxcompiler.dll` (24.6 MB), `vk_swiftshader.dll` (5.2 MB), `vulkan-1.dll` (0.9 MB) and `vk_swiftshader_icd.json` from the unpacked app folder. `LICENSES.chromium.html`, `d3dcompiler_47.dll`, `libEGL.dll`, `libGLESv2.dll` and all core Electron files are kept.
- Targets (x64): `portable` → `dist/MyIDM-1.0.0-portable.exe`; `nsis` (non-one-click, choosable dir, desktop + start-menu shortcuts, artifact `MyIDM-Setup-1.0.0.exe`).

Build results (electron-builder 26.18.0, Electron 45.8.2):

| Artifact | Before size opts | Final size (current build) | SHA-256 |
|---|---|---|---|
| `dist/MyIDM-1.0.0-portable.exe` | 127.7 MB | **113.33 MB** (118,829,958 bytes) | `F23C00EA2636AD18A5CE5281A08AEA2B92918DBFBE6A6CB3129F5CA3E814089A` |
| `dist/MyIDM-Setup-1.0.0.exe` | 138.4 MB | **122.57 MB** (128,521,860 bytes) | `2574D8CC24BA60AF2C64DDD74837DE01E74C82CC125107108F5C4BFBFDCBFF95` |
| `dist/win-unpacked/` | ~380 MB | **302.10 MB** | — |

- **Portable exe** smoke-tested three times in real portable mode (no `MYIDM_STATE_DIR`):
  - Default English (`empty-state.js`): exit 0, `dist\MyIDM-Data` created with `state.json` version 2 — `language: "en"` (default), `notifyOnStart: true`, `notifyOnComplete: true`, `minimizeToTray: true`, `launchAtLogin: false`, default `Downloads\MyIDM`, `tasks: []` — and `extension\` synced with 10 files whose icons match the build (`icon16` `968DF9D07FCE`, `icon32` `50F33ECBF0BA`, `icon48` `1399D0947C5F`, `icon128` `55892FEC83F8`); screenshot written.
  - Arabic (`language-ar.js`): exit 0, saved `language: "ar"`, screenshot confirms the packaged app renders the Arabic RTL Settings page (sidebar on the right, translated labels, 1008×656 window at display scaling).
  - Creator link (`credit.js`, latest rebuild): exit 0, state `language: "en"`, `notifyOnStart: true`, packaged screenshot confirms the larger blue linked credit in Settings → About ("Created by Mohamed Abdelaziz") and the sidebar; `app.asar` verified to contain the `https://mohamed-eldeeb.web.app` links (4 in `renderer/i18n.js`, 3 in `renderer/index.html`) and the `.credit-link` CSS rules.
  - `MyIDM-Data` was deleted after each run. Earlier round verified: UI renders without the removed GPU DLLs, Settings shows yt-dlp bundled 2026.12.12, FFmpeg found, Node.js runtime; Start-with-Windows toggle (HKCU Run entry `com.myidm.app = "<exe>" --hidden`) added when ON and removed when OFF.
- **`MyIDM-Setup-1.0.0.exe`** (+ `.blockmap` 0.13 MB): built; installer not executed in automated tests.
- **`dist/win-unpacked/`**: `locales/` has only `en-US.pak`; DLLs = `d3dcompiler_47.dll`, `electron_wer.dll`, `ffmpeg.dll`; `resources/` = `app.asar` (634,338 bytes / 0.60 MB, includes `renderer/i18n.js` and the updated `main.js`), `bin/yt-dlp.exe`, `extension/` (10 files), `app-update.yml`, `elevate.exe`.

No code-signing certificate is configured; electron-builder skips signing.

## 7. Limitations & notes

- **Video pause/resume** is approximate: yt-dlp is stopped and restarted with `--continue`; partial fragments are reused, and merged/MP3 tasks restart the final processing step.
- **Playlists** are expanded from a flat listing capped at the first **200** videos (`--playlist-end 200`); unavailable/private entries that yt-dlp omits are skipped, and the quality list is generic (no per-video sizes). Each video is a separate task in the playlist folder `<title> [<id>]`; removing a task does not delete the folder unless that video's file is deleted, and an empty playlist folder may remain. Adding the same playlist again only skips entries that are still queued/downloading/paused; already completed videos can be queued again. A watch URL with `&list=` expands the whole playlist (the list wins over the single video).
- **Non-resumable servers** (no `Accept-Ranges`) restart from the beginning when resumed.
- **DRM-protected streams** (Netflix, Spotify, etc.) are not supported by yt-dlp.
- **YouTube bot checks**: some videos require cookies from a signed-in browser (Settings → Media → Use browser cookies); cookie decryption can fail while the browser is open.
- **Clipboard capture** is a link-monitor prompt owned by MyIDM, not a browser-extension capture inside the page.
- **Extension installation** is manual via "Load unpacked" (no Chrome Web Store listing, no native messaging installer).
- **Portable exe** extracts Electron to a temp folder on each launch (standard electron-builder portable behavior), so first launch is a few seconds slower. Its data lives in `MyIDM-Data` next to the exe; if that location is read-only the app falls back to `%APPDATA%\MyIDM`.
- **Portable + `--hidden`:** the portable stub forwards all command-line arguments to the inner exe (`templates/nsis/portable.nsi`: `StdUtils.GetAllParameters` → `ExecWait … $R0`), so the startup entry `MyIDM-1.0.0-portable.exe --hidden` starts in the tray. Verified for the inner exe in dev packaged output (`startHidden=true`, window not shown); the portable stub's forwarding was confirmed from the electron-builder template.
- **Start with Windows** only works for the packaged app (dev runs are a no-op). The entry is per-user (HKCU) and has no admin requirement. If the user moves the portable exe, the entry is updated the next time the app starts with the setting still on.
- **Removed GPU components** (`dxcompiler.dll`, `vk_swiftshader.dll`, `vulkan-1.dll`): only used by WebGPU and the software-Vulkan WebGL fallback, neither of which MyIDM uses. Smoke-tested: no errors on stderr, UI renders, GPU cache is created, API and downloads work. On machines without any working D3D11 driver Chromium falls back to its normal software rasterizer.
- **Notifications** depend on Windows notification settings (Focus Assist / Do Not Disturb or disabled notifications for the app can hide them); the app logs every notification regardless. Native Windows toasts are only created in packaged builds outside test/smoke runs (`app.isPackaged && MYIDM_SMOKE !== '1' && !MYIDM_STATE_DIR`), so dev runs and automated tests never pop up toasts labelled "Electron" and never open Electron's welcome window. Detection runs on the engine's `change` event as well as the 400 ms tick, so even very fast downloads log a start notification before their completion notification; clicking a native notification focuses MyIDM via `showMainWindow()`.
- **Language**: English and Arabic cover the app UI, tray menu, notifications, and extension popup/context-menu/notification strings. Dynamic engine messages (yt-dlp/network error text, unknown media phases) fall back to their original English text. The `language` setting is stored in `state.json` (default `en`); switching applies immediately without a restart. Dates/speed/ETA units and RTL layout follow the selected language.
- **Window size**: default 1008×656 with minimum 860×540 (20% smaller than before); narrow widths hide the ETA column and brand subtitle through the responsive breakpoints.
- The build produces unsigned executables (SmartScreen may warn on other machines).
