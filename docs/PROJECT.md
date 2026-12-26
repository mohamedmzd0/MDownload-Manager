# MyIDM — Project Documentation

## 1. Goal

Build a complete IDM-like Windows download manager as a standalone Electron app:

- Fast **multi-connection** downloads (parallel byte-range segments that split dynamically).
- **Pause & resume**, including across app restarts, with integrity guarantees.
- **Queueing** with a configurable number of simultaneous downloads and a global **speed limit**.
- Live **speed, progress, ETA** and per-status views (All / Downloading / Queued & Paused / Completed / Failed / Media).
- **Browser integration** for Chrome and Edge (download takeover, right-click menu, media sniffing).
- **Media downloads** from YouTube, Facebook, Instagram, TikTok, X, Vimeo and other yt-dlp–supported sites, with a **quality picker** and FFmpeg merge / MP3 extraction.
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

- Single-instance lock; a second launch focuses the existing window.
- Frameless window (`titleBarStyle: 'hidden'` + `titleBarOverlay`) 1260×820, min 980×640, dark background.
- Resolves bundled resources in dev (`__dirname/bin`, `__dirname/extension`) and packaged modes (`process.resourcesPath/bin` for yt-dlp). In packaged builds `syncBundledExtension()` copies `resources/extension` to the persistent `%APPDATA%\MyIDM\extension` (comparing file contents, so app updates refresh it), because the portable exe unpacks resources into a temp folder that is deleted on exit. The Settings page's "Open folder" / "Copy path" buttons point to that stable folder.
- **IPC handlers**:

| Channel | Purpose |
|---|---|
| `engine:snapshot` | Full snapshot + app info (port, tools, extension folder) |
| `app:info` | App/version/paths/tool status |
| `engine:isMediaUrl` | Whether a URL belongs to a known media site |
| `engine:add` | Add a direct HTTP download |
| `media:info` | Fetch media metadata + quality options |
| `media:add` | Add a media download task |
| `engine:pause`, `engine:resume`, `engine:pauseAll`, `engine:resumeAll` | Task control |
| `engine:remove` (`{id, deleteFile}`), `engine:clearCompleted` | Remove tasks / delete files |
| `settings:get`, `settings:set` | Read/update settings |
| `dialog:chooseDir`, `dialog:chooseFile` | Native dialogs |
| `shell:openFile`, `shell:showInFolder`, `shell:openPath` | Open files/folders |
| `app:openExtensionFolder`, `app:copyText`, `app:openExternal`, `app:notify` | Misc helpers |

- **Push updates**: every 400 ms a snapshot is sent to the renderer; completion notifications are triggered when a task transitions to `completed`.
- **Tray**: Open, Add new download, Pause all, Resume all, Exit. Optional "minimize to tray on close".
- **Clipboard monitor**: every 900 ms checks for a new single-token `http(s)` URL and offers "Link copied → Download" in the UI.
- **Shutdown**: `before-quit` intercepts once, calls `engine.shutdown()` (pauses active tasks and saves them as `queued` so they auto-resume on the next launch), closes the API server, destroys the tray, then quits (with a 2.5 s safety exit).
- **Smoke-test hooks** (env vars): `MYIDM_SMOKE=1`, `MYIDM_SMOKE_OUT`, `MYIDM_SMOKE_DELAY`, `MYIDM_STATE_DIR`, `MYIDM_SMOKE_JS` (path to a script executed in the renderer via `executeJavaScript` before capture — used to open modals/settings and return diagnostics), `MYIDM_SMOKE_SETTLE` (extra ms to wait before capture). The app captures a PNG via `capturePage()`, then quits.

### 4.2 Preload — `preload.js`

Exposes `window.myidm` through `contextBridge` (context isolation on, node integration off): `snapshot`, `appInfo`, `isMediaUrl`, `addDownload`, `mediaInfo`, `addMedia`, `pause`, `resume`, `pauseAll`, `resumeAll`, `remove`, `clearCompleted`, `setSettings`, `chooseDir`, `chooseFile`, `openFile`, `showInFolder`, `openPath`, `openExtensionFolder`, `copyText`, `openExternal`, and event subscriptions `onUpdate`, `onClipboardUrl`, `onOpenAdd`.

### 4.3 Download engine

#### `DownloadEngine.js`

- Owns the task map (`Map<id, HttpDownload|MediaTask>`), settings, `SpeedLimiter`, and the total speed.
- **Settings** (see README table). Saved settings win over constructor defaults on later runs; `defaultSettings()` lists all keys and `_normalizeSettings()` clamps ranges.
- **`addUrl(url, opts)`**: validates the URL, picks `media` vs `http`, dedupes against active/paused tasks with the same URL (returns `{task, existing:true}`), creates the task, and schedules `pump()`.
- **Queue / `pump()`**: active = `probing` + `downloading`; fills free slots (`maxConcurrent`) with the oldest `queued` tasks by `addedAt`. Called on every task change and settings update.
- **`_tick()` (every 500 ms)**: computes per-task speed with an EMA (`prev*0.55 + inst*0.45`) and ETA from remaining bytes, sums `totalSpeed`, schedules a periodic save while active.
- **Persistence**: `state.json` (`{version, savedAt, settings, tasks}`), written via temp file + rename (fallback direct write), debounced (250 ms on task changes, 2 s while active) with rescheduling so an earlier save is never pushed back. On load, interrupted `downloading`/`probing` tasks become `queued` (if `autoStart`) or `paused`.
- **Statuses**: `probing`, `downloading`, `queued`, `paused`, `completed`, `error`.
- **`getSnapshot()`**: items sorted newest-first with `queuePos` for queued tasks, plus `totalSpeed`, `activeCount`, `queueCount`, `settings`.

#### `HttpDownload.js`

- **Probe** (once per task): `probe()` sends `Range: bytes=0-0`, follows redirects, retries without Range on 400/416/501, and extracts final URL, size, MIME, Range support, and filename (`Content-Disposition` preferred, then URL path).
- **Segmentation**: splits files ≥ 512 KB into up to `connections` contiguous segments (each ≥ 256 KB; smaller files use one stream). Segments are `{start, end, done}` and written in place into `<file>.part` with positional `fd.write` calls, so parallel writes never collide.
- **Resume**: `.part` + segment progress are persisted; on resume the file descriptor and segment list are reused and only missing byte ranges are requested (`Range: bytes=from-end`, `accept-encoding: identity`). A `206` with a mismatched start offset or total size is treated as a fatal "file changed" error.
- **Dynamic splitting**: when one segment finishes, it asks the largest remaining segment to split cooperatively (`splitRequested`); the owning loop cuts its remaining range in half and launches a new loop, keeping the connection count near the configured maximum until the tail.
- **Servers without Range support**: detected at probe (`resumable=false`) and downloaded as a single clean stream from byte 0; resuming restarts from the beginning (shown in the UI as "will restart on resume"). If a server unexpectedly answers `200` to a ranged request, the task fails with a clear restart message and marks itself non-resumable.
- **Retries**: up to 8 per segment with linear backoff (1 s × attempt, capped at 4 s); 4xx (except 408/429) are treated as fatal. `416` and size mismatches produce specific errors.
- **Finalize**: renames `.part` to the final name (adding ` (1)`, ` (2)`… if the target appeared meanwhile), falling back to copy + delete.
- **Headers**: default Chrome-like User-Agent, optional `referer` (page URL), custom `cookie`/headers from the API/advanced dialog.
- **Pause/remove**: aborts all controllers and destroys responses, awaits loop termination, closes the descriptor; `remove(deleteFile)` deletes `.part` and the final file when asked.
- **`toPublic()`** adds `connections`, `activeConnections`, `resumable`, `mime`, `queuePos`. Before a file name is known (or if probing failed) the row name falls back to the URL's file name for `error` tasks and to "Analyzing…" otherwise.

#### `http.js`

`DEFAULT_UA`, `sleep`, `sanitizeFilename` (strips control/invalid chars, reserved device names, length ≤ 160), `parseContentDisposition` (RFC 5987 `filename*` + latin1→utf8 fix), `filenameFromUrl`, `uniquePath`, `rawRequest`, `requestFollowing` (up to 10 redirects), `parseContentRange`, `probe`, `normalizeHeaders`.

#### `SpeedLimiter.js`

Shared leaky-bucket limiter used by each `HttpDownload` chunk before writing: `acquire(bytes)` reserves a time slot and waits until it is allowed, so the cap applies to the sum of all downloads. `setLimit(bytesPerSec)` (0 = disabled) takes effect immediately, including for downloads already running.

#### `media.js`

- **`MEDIA_HOST_PATTERNS` / `isMediaUrl`**: YouTube, youtu.be, Facebook, fb.watch, fb.com, Instagram, TikTok, Twitter, X, Vimeo, Dailymotion, Twitch, SoundCloud, Bilibili, Reddit, Pinterest, LinkedIn, Snapchat, Rumble, Streamable, VK, OK.ru, Bandcamp. Kept in sync with the extension's `api.js`.
- **`resolveTools({binDir, ffmpegPath, mediaCookiesBrowser})`** → `{ytdlp, ffmpeg, deno, node, cookies}`: bundled `bin/yt-dlp.exe` (falls back to PATH), FFmpeg from explicit path → `where ffmpeg` → WinGet Links, optional `bin/deno.exe`, Node from PATH.
- **`ytDlpBaseArgs`**: adds `--js-runtimes node:<path>` (or deno) if the yt-dlp build supports it (checked once via `--help`), and `--cookies-from-browser` when configured.
- **`fetchMediaInfo` / `summarizeInfo`**: runs `yt-dlp -J --no-playlist`, unwraps playlist entries, returns `{id, title, uploader, duration, thumbnail, webpageUrl, extractor, isLive, options}`.
- **`buildOptions`**: `Best quality (video + audio)` + up to 8 heights (`2160p (4K)`, `1440p (2K)`, `1080p (Full HD)`, `720p (HD)`, …) + `Audio only — MP3`. Selectors prefer MP4 video + M4A audio when FFmpeg is available; without FFmpeg only single-file formats are used and audio keeps its original format.
- **`approxSize`**: estimates each option's size from the format list the way the selectors choose: at the highest resolution with known sizes, prefer a video-only stream (MP4 first, largest) + best M4A audio; fall back to a progressive file; audio-only uses the best M4A audio. Returns `null` when no size is known (the UI then omits "~size"). Example (Big Buck Bunny 4K): Best ≈ 698 MB, 1440p ≈ 340 MB, 1080p ≈ 298 MB, 720p ≈ 182 MB, 360p ≈ 48.3 MB, MP3 ≈ 29.3 MB.
- **`buildDownloadArgs`**: `--newline --no-playlist --no-warnings --continue --no-mtime --concurrent-fragments 4 --socket-timeout 30 --retries 10 --fragment-retries 10`, a `--progress-template` emitting `MYIDM_PROG <downloaded> <total> <total_estimate> <speed> <eta>`, `--print after_move:MYIDM_FILE <filepath>`, `-o <base>.%(ext)s`, `-f <selector>`, `--merge-output-format mp4` or `-x --audio-format mp3`, `--ffmpeg-location`.
- **`cleanYtError` / `augmentError`**: pick the real `ERROR:` line and append a hints for "Sign in to confirm you're not a bot" (enable browser cookies). **`killTree`**: `taskkill /T /F` on Windows.

#### `MediaTask.js`

- Lifecycle: `probing` (metadata if unknown) → `downloading` → `completed` / `error`; `pause()` kills the yt-dlp process tree and waits for the run to settle; resuming re-runs yt-dlp with `--continue`, which picks up `.part` files.
- Output naming: `<sanitized title> [<media id>].<ext>` with collision counter, `%` escaped for yt-dlp templates.
- Progress: parses `MYIDM_PROG` lines, detects a new phase when the byte counter restarts (video then audio), accumulates completed phases into `downloaded`/`size`, and exposes a human `phase` ("Downloading…", "Merging video and audio…", "Converting audio to MP3…", "Processing…").
- Completion: prefers the `MYIDM_FILE` path; falls back to scanning the folder for files starting with the base name and excluding `.part/.ytdl/.temp/.tmp`. Stats the file and marks completed.
- Errors: takes the last `ERROR:` line from stderr or stdout, passed through `augmentError`; missing yt-dlp binary gives "yt-dlp was not found on this system".
- Persistence: saves title/uploader/thumbnail/duration/option/formatLabel/probed/baseName/info so a probed task restores without re-fetching metadata.

### 4.4 Local API — `src/server/apiServer.js`

- HTTP server bound to **127.0.0.1** only. Tries `port … port+11` on `EADDRINUSE`/`EACCES` and persists the actual port back to settings.
- **CORS**: only requests with no `Origin` (curl/native) or `chrome-extension://`, `moz-extension://`, `edge-extension://`, `safari-web-extension://` origins are accepted; others get `403`. Handles `OPTIONS` preflight and `Access-Control-Allow-Private-Network: true`.
- Request bodies are JSON, capped at 2 MB.
- Endpoints:

| Method | Path | Body | Result |
|---|---|---|---|
| GET | `/ping` | — | `{ok, app:'MyIDM', version, port, active}` |
| GET | `/list` | — | `{ok, totalSpeed, items:[{id, kind, url, fileName, size, downloaded, status, speed, eta, error}]}` |
| POST | `/media/info` | `{url}` | `{ok, info}` (same shape as `media:info`) |
| POST | `/download` | `{url, fileName?, referer?/pageUrl?, userAgent?, cookie?, option?{id,label,height,audioOnly,selector}, title?, uploader?, thumbnail?, duration?, forceMedia?}` | `{ok, id, kind, existing, fileName}` |
| POST | `/pause` | `{id}` | `{ok}` |
| POST | `/resume` | `{id}` | `{ok}` |

`forceMedia: true` routes a URL through the media (yt-dlp) path regardless of host — used by the extension for sniffed HLS/DASH streams. Errors return `{ok:false, error}` with HTTP 400/403/404/500.

### 4.5 Renderer — `renderer/`

- **`index.html`**: inline SVG symbol sprite, titlebar (logo, total speed pill), sidebar (New Download, 7 nav views with counts, total speed card, API hint), topbar (title, search, Resume all / Pause all / Clear completed), downloads list header + rows container + empty state, settings grid (4 cards: Downloads, Browser Integration, Media, About), three modals (Add URL, Media quality picker, Confirm), toast container. CSP allows only self scripts, https/http/data images, and localhost `connect-src` (for the "Test connection" button).
- **`style.css`**: dark theme via CSS variables, custom scrollbars, rows with status-based colors (blue downloading, green completed, red error, gray paused), indeterminate animated bar for unknown sizes, file-type icon gradient badges, toggle switches, modals with backdrop blur, toasts, responsive breakpoints at 1180/1120/1020 px.
- **`app.js`**:
  - **State & patching**: `applySnapshot()` updates counts, header stats, and patches rows in place keyed by task id (rows are created once and updated, order synced via `insertBefore`), so live progress doesn't flicker.
  - **Views**: `all`, `downloading`, `queued`, `completed`, `failed`, `media`, `settings`, each with its own empty-state copy; client-side search across file name, URL and title.
  - **Row actions**: pause/resume/retry, open file, show in folder, remove (completed rows open a 3-way confirm: Cancel / Remove from list / Delete file; others confirm with "partial data will be deleted").
  - **Add flow**: validates URL, asks main via `isMediaUrl`; media sites open the quality modal, others call `addDownload` with save dir, optional file name/referer/cookie/connections.
  - **Media flow**: `mediaInfo(url)` with loading spinner and error box, thumbnail (hidden on error), title/meta/URL, quality `<select>` with estimated sizes, save dir, note about FFmpeg availability, then `addMedia`.
  - **Settings**: `[data-setting]` inputs save on `change` and toast; dir picker, FFmpeg picker, open extension folder / copy path, "Test connection" pings `/ping` on the active port (2.5 s timeout), tool status lines (yt-dlp bundled/version, FFmpeg path, JS runtime), about card.
  - **Clipboard toast**: "Link copied: …" with a primary Download action that starts the add flow (media or direct).
  - **Global**: Escape closes the topmost modal; toast stack capped at 4; double-click row opens completed files or resumes paused/failed ones.

### 4.6 Browser extension — `extension/` (MV3)

- **`manifest.json`**: MV3, permissions `downloads`, `storage`, `contextMenus`, `notifications`, `webRequest`, `tabs`, host permission `<all_urls>`, service worker `background.js`, action popup.
- **`api.js`** (shared global `MyIDM`): port list 51234–51245, media-host list, `findServer()` (cached port in `chrome.storage.local`, falls back to parallel `/ping` scan of all ports), `apiPost`, `download`, `mediaInfo`, per-tab media list in `chrome.storage.session` with action badge count, byte/duration formatters, `prettyNameFromUrl`.
- **`background.js`**:
  - Context menus: "Download with MyIDM" (link/image/video/audio) and "Download this page with MyIDM"; sends the tab URL as `referer`.
  - **Download takeover**: on `chrome.downloads.onCreated`, skips blob/data/firefox-only URLs, own extension downloads `.crdownload/.tmp`, and duplicates within 6 s; only intercepts if `/ping` succeeds; POSTs `/download`, then cancels and erases the browser download (erase retried on `onChanged` interrupted).
  - **Media sniffing**: clears a tab's list on `main_frame` navigation; on `onHeadersReceived` classifies HLS (`.m3u8`/mpegurl), DASH (`.mpd`/dash+xml), audio, video by content-type/URL; ignores segments, images/text/fonts, files < 150 KB; stores up to 12 entries per tab (url, kind, contentType, size, time, pageUrl).
  - Notifications for added/failed downloads; removes session data on tab close.
- **`popup.html / popup.css / popup.js`**:
  - Header connection status; offline banner with retry.
  - For known media pages: calls `/media/info`, shows title/meta, quality `<select>`, "Download with MyIDM" → sends option/title/uploader/thumbnail/duration.
  - For other pages: lists sniffed media with kind/size/content-type and per-item Download (`forceMedia: true` for streams, nice file name for direct files, referer = tab URL); "Send this page link to MyIDM" button.
  - Footer checkbox "Take over browser downloads" persisted in `chrome.storage.local` (`intercept`, default true).

### 4.7 Scripts

| Script | What it does |
|---|---|
| `scripts/test-engine.js` | Headless HTTP engine suite against local test servers: (1) multi-connection download, filename, completion, byte-for-byte integrity; (2) pause mid-download then resume; (3) state persists across simulator restart; (4) redirect + server without Range support; (5) 404 error, queue concurrency, retry; (6) speed limiter. Uses `MYIDM_STATE_DIR`-style temp dirs. |
| `scripts/test-media.js` | (1) media info + format options on `download.samplelib.com/mp4/sample-5s.mp4`; (2) yt-dlp download with progress (2.85 MB MP4); (3) persisted media task restores. Needs internet. |
| `scripts/e2e-api.js` | Launches Electron against a temp state on API port 51334 and checks the real API end-to-end: CORS (extension origin allowed, web origin 403, 400 on bad input), direct download of `samplelib` MP4 via `/download`, completed-URL re-download vs. active-URL dedupe, `/media/info` for YouTube, 144p media task through `/download {forceMedia}`, file exists as MP4, FFprobe confirms video+audio streams and duration, `/pause` + `/resume` round-trip. **19 checks passing.** |
| `scripts/smoke-ui.js` | Starts a local download server on :8123, seeds a temp state on API port 51333, launches Electron with smoke hooks, adds a 404 link, a long download (paused), a fast one, and another long one, then saves a screenshot. Optional 2nd arg = smoke JS file, 3rd arg = output PNG. |
| `scripts/smoke-js/*.js` | Renderer scripts run before the smoke screenshot: `add-modal.js` (open Add dialog + advanced options), `settings.js` (Settings page), `media-modal.js` (submit a YouTube URL, wait for info + thumbnail, report options), `tools.js` (Settings scrolled to tool status), `probe-add.js` (debug modal visibility). |
| `scripts/make-icon.js` | Dependency-free PNG/ICO generator: rounded blue→cyan gradient square with white arrow and tray, SDF-rendered → `assets/icon.png` (512), `assets/icon.ico` (16–256), `extension/icons/icon{16,32,48,128}.png`. |

### 4.8 Icons & branding

`assets/icon.ico` (multi-size PNG-in-ICO 16/24/32/48/64/128/256), `assets/icon.png` (512), extension icons; the titlebar shows an inline SVG version of the same mark.

## 5. Key data flows

**Direct download from the UI**
`Add modal → submitAddForm → isMediaUrl? no → addDownload({url, opts}) → engine.addUrl → task (queued) → pump → probe (Range 0-0) → downloading (segments in .part) → finalize rename → completed`.

**Media download from the UI**
`Add modal → isMediaUrl? yes → media modal → media:info → yt-dlp -J → options → user picks quality → media:add → MediaTask (probing/downloading) → yt-dlp with progress template → [ffmpeg merge/mp3] → MYIDM_FILE → completed`.
If the URL came from the extension's popup / `/download` with `forceMedia`, the URL goes straight to the media path and metadata is fetched as part of the task.

**Browser download takeover**
`User clicks a link → Chrome creates download → extension background onCreated → /ping, /download on localhost → MyIDM queues task → chrome.downloads.cancel/erase`. If MyIDM is not running or rejects the request, nothing is cancelled.

**Sniffed stream**
`Page loads media → extension onHeadersReceived → tab media list + badge → popup lists items → Download → /download {url, referer, forceMedia:true} → MediaTask → yt-dlp handles HLS/DASH`.

**Shutdown / restore**
`before-quit → engine.shutdown(): pause active → save as queued → close API/tray → quit`. Next launch: tasks load as `queued` and `pump()` resumes them from `.part` files.

## 6. Build & packaging

`package.json` → `build`:
- `appId com.myidm.app`, product name `MyIDM`, output `dist/`, build resources `assets/`.
- `files`: `main.js`, `preload.js`, `src/**/*`, `renderer/**/*`, `extension/**/*`, `assets/**/*`, `package.json` (packed into `app.asar`).
- `extraResources`: `bin/**/*` → `resources/bin` (so packaged `main.js` finds `process.resourcesPath/bin/yt-dlp.exe`) and `extension/**/*` → `resources/extension` (copied by the app into `%APPDATA%\MyIDM\extension` at startup, see §4.1).
- Targets (x64): `portable` → `dist/MyIDM-1.0.0-portable.exe`; `nsis` (non-one-click, choosable dir, desktop + start-menu shortcuts, artifact `MyIDM-Setup-1.0.0.exe`).

Build results (electron-builder 26.18.0, Electron 45.8.2):

| Artifact | Size | Status |
|---|---|---|
| `dist/MyIDM-1.0.0-portable.exe` | 127.7 MB | Built and smoke-tested: launches, API on 51234, Settings shows yt-dlp bundled 2026.12.12, FFmpeg found, Node.js runtime, extension synced to `%APPDATA%\MyIDM\extension`. |
| `dist/MyIDM-Setup-1.0.0.exe` (+ `.blockmap`) | 138.4 MB | Built; installer not executed in automated tests. |
| `dist/win-unpacked/` | — | Unpacked build; `resources/` contains `app.asar`, `bin/yt-dlp.exe`, `extension/`. |

No code-signing certificate is configured; electron-builder skips signing.

## 7. Limitations & notes

- **Video pause/resume** is approximate: yt-dlp is stopped and restarted with `--continue`; partial fragments are reused, and merged/MP3 tasks restart the final processing step.
- **Non-resumable servers** (no `Accept-Ranges`) restart from the beginning when resumed.
- **DRM-protected streams** (Netflix, Spotify, etc.) are not supported by yt-dlp.
- **YouTube bot checks**: some videos require cookies from a signed-in browser (Settings → Media → Use browser cookies); cookie decryption can fail while the browser is open.
- **Clipboard capture** is a link-monitor prompt owned by MyIDM, not a browser-extension capture inside the page.
- **Extension installation** is manual via "Load unpacked" (no Chrome Web Store listing, no native messaging installer).
- **Portable exe** extracts Electron to a temp folder on each launch (standard electron-builder portable behavior), so first launch is a few seconds slower.
- The build produces unsigned executables (SmartScreen may warn on other machines).
