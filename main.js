'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, Tray, Menu, nativeImage, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');
const { DownloadEngine } = require('./src/engine/DownloadEngine');
const { startApiServer } = require('./src/server/apiServer');
const media = require('./src/engine/media');

const APP_NAME = 'MyIDM';
app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId('com.myidm.app');

// Portable builds keep their data next to the executable (truly portable).
// Must happen before requestSingleInstanceLock(), which stores its lock under userData.
if (process.env.PORTABLE_EXECUTABLE_DIR) {
  try {
    const portableData = path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'MyIDM-Data');
    fs.mkdirSync(portableData, { recursive: true });
    app.setPath('userData', portableData);
  } catch (err) {
    console.log('[MyIDM] portable data folder unavailable, using default:', err && err.message);
  }
} else if (process.env.MYIDM_STATE_DIR) {
  // Test / automation runs: keep Electron's lock and cache out of the real profile
  // so a running installed MyIDM does not interfere with the test instance.
  try {
    const testData = path.resolve(process.env.MYIDM_STATE_DIR);
    fs.mkdirSync(testData, { recursive: true });
    app.setPath('userData', testData);
  } catch (err) {
    console.log('[MyIDM] test data folder unavailable:', err && err.message);
  }
}

// Launched with --hidden (e.g. from Windows startup) -> stay in the tray.
const startHidden = process.argv.includes('--hidden');
let trayHintShown = false;

const gotLock = app.requestSingleInstanceLock();

let mainWindow = null;
let tray = null;
let engine = null;
let api = null;
let serverPort = 51234;
let isQuitting = false;
let readyToQuit = false;
let updateTimer = null;
let clipboardTimer = null;
let lastClipboard = '';
let ytdlpVersionCache = null;

const isDev = !app.isPackaged;
const iconPath = path.join(__dirname, 'assets', 'icon.png');
const iconIcoPath = path.join(__dirname, 'assets', 'icon.ico');

function resolveDirs() {
  const binDir = app.isPackaged ? path.join(process.resourcesPath, 'bin') : path.join(__dirname, 'bin');
  // Packaged builds (especially the portable exe) unpack resources into a temp folder
  // that disappears on exit, so the extension is copied to a stable folder under userData.
  const extensionDir = app.isPackaged
    ? path.join(app.getPath('userData'), 'extension')
    : path.join(__dirname, 'extension');
  return { binDir, extensionDir };
}

/** Copies the bundled extension into the persistent extensionDir (packaged builds only). */
function syncBundledExtension() {
  if (!app.isPackaged) return;
  try {
    const src = path.join(process.resourcesPath, 'extension');
    const { extensionDir } = resolveDirs();
    if (!fs.existsSync(src)) return;
    const walk = (rel = '') => {
      const fromDir = path.join(src, rel);
      const toDir = path.join(extensionDir, rel);
      fs.mkdirSync(toDir, { recursive: true });
      for (const ent of fs.readdirSync(fromDir, { withFileTypes: true })) {
        const relPath = path.join(rel, ent.name);
        const from = path.join(src, relPath);
        const to = path.join(extensionDir, relPath);
        if (ent.isDirectory()) {
          walk(relPath);
          continue;
        }
        let same = false;
        try {
          same = fs.readFileSync(from).equals(fs.readFileSync(to));
        } catch {
          same = false;
        }
        if (!same) fs.copyFileSync(from, to);
      }
    };
    walk();
  } catch (err) {
    log('extension sync failed:', err.message);
  }
}

function log(...args) {
  console.log('[MyIDM]', ...args);
}

/**
 * Registers/unregisters MyIDM in the Windows startup items (HKCU Run), launched
 * hidden so it starts in the tray. For the portable exe the startup entry must
 * point at the portable executable itself, not the temp-extracted inner exe.
 */
function applyLaunchAtLogin(enabled) {
  if (process.platform !== 'win32') return;
  if (!app.isPackaged) return; // dev runs would register electron.exe without the app
  try {
    const entry = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
    app.setLoginItemSettings({ openAtLogin: !!enabled, path: entry, args: ['--hidden'] });
    log(enabled ? 'launch at login enabled:' : 'launch at login disabled:', entry);
  } catch (err) {
    log('launch-at-login update failed:', err.message);
  }
}

function getYtdlpVersion(tools) {
  if (ytdlpVersionCache) return ytdlpVersionCache;
  try {
    ytdlpVersionCache = execFileSync(tools.ytdlp, ['--version'], { encoding: 'utf8', windowsHide: true, timeout: 10000 }).trim();
  } catch {
    ytdlpVersionCache = '';
  }
  return ytdlpVersionCache;
}

function appInfo() {
  const { binDir, extensionDir } = resolveDirs();
  let tools = { ytdlp: 'yt-dlp', ffmpeg: null, deno: null, node: null, cookies: '' };
  try {
    tools = engine ? engine.getTools() : media.resolveTools({ binDir });
  } catch {
    /* ignore */
  }
  const ytdlpExists = (() => {
    try {
      return fs.existsSync(tools.ytdlp);
    } catch {
      return false;
    }
  })();
  return {
    name: APP_NAME,
    version: app.getVersion(),
    isPackaged: app.isPackaged,
    extensionDir,
    dataDir: app.getPath('userData'),
    binDir,
    port: serverPort,
    apiRunning: !!api,
    tools: {
      ytdlp: tools.ytdlp,
      ytdlpExists,
      ytdlpBundled: tools.ytdlp === path.join(binDir, 'yt-dlp.exe'),
      ytdlpVersion: getYtdlpVersion(tools),
      ffmpeg: tools.ffmpeg || '',
      ffmpegOk: !!tools.ffmpeg,
      deno: tools.deno || '',
      node: tools.node || '',
    },
  };
}

function buildSnapshot() {
  const snap = engine.getSnapshot();
  return { ...snap, app: appInfo() };
}

// ------------------------------------------------------------------ window

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1260,
    height: 820,
    minWidth: 980,
    minHeight: 640,
    show: false,
    backgroundColor: '#0b0f17',
    icon: iconIcoPath,
    title: APP_NAME,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0b0f17', symbolColor: '#93a4bd', height: 46 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWindow.once('ready-to-show', () => {
    if (!startHidden) mainWindow.show();
  });
  mainWindow.on('close', (e) => {
    if (!isQuitting && engine && engine.settings.minimizeToTray) {
      e.preventDefault();
      mainWindow.hide();
      if (!trayHintShown && process.env.MYIDM_SMOKE !== '1') {
        trayHintShown = true;
        try {
          if (Notification.isSupported()) {
            new Notification({
              title: `${APP_NAME} is still running`,
              body: 'Downloads continue in the background. Use the tray icon to reopen or exit.',
            }).show();
          }
        } catch {
          /* ignore */
        }
      }
    }
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

function showMainWindow() {
  if (!mainWindow) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function createTray() {
  try {
    const img = nativeImage.createFromPath(iconPath);
    tray = new Tray(img.resize({ width: 16, height: 16 }));
    tray.setToolTip(`${APP_NAME} — Internet Download Manager`);
    const menu = Menu.buildFromTemplate([
      { label: 'Open MyIDM', click: showMainWindow },
      {
        label: 'Add new download…',
        click: () => {
          showMainWindow();
          if (mainWindow) mainWindow.webContents.send('ui:open-add');
        },
      },
      { type: 'separator' },
      { label: 'Pause all', click: () => engine && engine.pauseAll() },
      { label: 'Resume all', click: () => engine && engine.resumeAll() },
      { type: 'separator' },
      {
        label: 'Exit',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(menu);
    tray.on('double-click', showMainWindow);
  } catch (err) {
    log('tray creation failed:', err.message);
  }
}

// --------------------------------------------------------------------- IPC

function cleanError(err) {
  const msg = (err && err.message) || String(err);
  return msg.replace(/^Error invoking remote method '[^']+':\s*/i, '').replace(/^Error:\s*/i, '');
}

function registerIpc() {
  const handle = (channel, fn) => {
    ipcMain.handle(channel, async (event, ...args) => {
      try {
        return await fn(event, ...args);
      } catch (err) {
        throw new Error(cleanError(err));
      }
    });
  };

  handle('engine:snapshot', () => buildSnapshot());
  handle('app:info', () => appInfo());

  handle('engine:isMediaUrl', (_e, url) => media.isMediaUrl(url));

  handle('engine:add', (_e, payload = {}) => {
    const { url, opts = {} } = payload;
    const { task, existing } = engine.addUrl(url, opts);
    return { id: task.id, kind: task.kind, existing: !!existing, fileName: task.fileName || '' };
  });

  handle('media:info', async (_e, url) => {
    return engine.fetchMediaInfo(url);
  });

  handle('media:add', (_e, payload = {}) => {
    const { url, info = {}, option = null } = payload;
    const opts = {
      kind: 'media',
      option,
      title: info.title || '',
      uploader: info.uploader || '',
      thumbnail: info.thumbnail || '',
      duration: info.duration || 0,
      info: info && Array.isArray(info.options) ? info : null,
      formatLabel: option?.label || '',
      dir: payload.dir,
    };
    const { task, existing } = engine.addUrl(url, opts);
    return { id: task.id, kind: task.kind, existing: !!existing };
  });

  handle('engine:pause', (_e, id) => engine.pause(id));
  handle('engine:resume', (_e, id) => engine.resume(id));
  handle('engine:pauseAll', () => engine.pauseAll());
  handle('engine:resumeAll', () => engine.resumeAll());
  handle('engine:remove', (_e, { id, deleteFile = false } = {}) => engine.remove(id, deleteFile));
  handle('engine:clearCompleted', (_e, deleteFiles = false) => engine.clearCompleted(deleteFiles));

  handle('settings:get', () => engine.settings);
  handle('settings:set', (_e, patch = {}) => {
    const before = { ...engine.settings };
    const next = engine.updateSettings(patch);
    if (before.launchAtLogin !== next.launchAtLogin) applyLaunchAtLogin(next.launchAtLogin);
    return next;
  });

  handle('dialog:chooseDir', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose download folder',
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: engine.settings.downloadDir,
    });
    if (res.canceled || !res.filePaths.length) return null;
    return res.filePaths[0];
  });

  handle('dialog:chooseFile', async (_e, filters) => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose file',
      properties: ['openFile'],
      filters: filters || [{ name: 'Executable', extensions: ['exe'] }],
    });
    if (res.canceled || !res.filePaths.length) return null;
    return res.filePaths[0];
  });

  handle('shell:openFile', async (_e, filePath) => {
    if (!filePath) return 'No file path';
    if (!fs.existsSync(filePath)) {
      // Maybe the file was moved/renamed slightly; open the containing folder instead.
      return 'The file no longer exists at its saved location.';
    }
    const err = await shell.openPath(filePath);
    return err || '';
  });

  handle('shell:showInFolder', (_e, filePath) => {
    if (filePath && fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath);
      return true;
    }
    if (filePath && fs.existsSync(path.dirname(filePath))) {
      shell.openPath(path.dirname(filePath));
      return true;
    }
    return false;
  });

  handle('shell:openPath', async (_e, dir) => {
    if (!dir) return 'No path';
    if (!fs.existsSync(dir)) {
      try {
        fs.mkdirSync(dir, { recursive: true });
      } catch {
        /* ignore */
      }
    }
    const err = await shell.openPath(dir);
    return err || '';
  });

  handle('app:openExtensionFolder', async () => {
    const { extensionDir } = resolveDirs();
    if (!fs.existsSync(extensionDir)) return 'Extension folder not found: ' + extensionDir;
    const err = await shell.openPath(extensionDir);
    return err || '';
  });

  handle('app:copyText', (_e, text) => {
    clipboard.writeText(String(text || ''));
    return true;
  });

  handle('app:openExternal', async (_e, url) => {
    if (/^https?:\/\//i.test(url)) await shell.openExternal(url);
    return true;
  });

  handle('app:notify', (_e, { title, body } = {}) => {
    try {
      if (Notification.isSupported()) new Notification({ title: title || APP_NAME, body: body || '' }).show();
    } catch {
      /* ignore */
    }
    return true;
  });
}

// -------------------------------------------------------------------- boot

async function bootstrap() {
  const { binDir } = resolveDirs();
  syncBundledExtension();
  const stateDir = process.env.MYIDM_STATE_DIR || app.getPath('userData');
  const defaultDir = path.join(app.getPath('downloads'), 'MyIDM');

  engine = new DownloadEngine({
    stateDir,
    binDir,
    settings: { downloadDir: defaultDir || path.join(os.homedir(), 'Downloads', 'MyIDM') },
  });

  engine.on('change', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    // completion notifications are sent from the update loop
  });

  try {
    api = await startApiServer({
      engine,
      port: engine.settings.port,
      version: app.getVersion(),
      log,
      onPort: (p) => {
        serverPort = p;
        if (p !== engine.settings.port) {
          engine.settings.port = p;
          engine.saveNow().catch(() => {});
        }
      },
    });
  } catch (err) {
    log('API server failed to start:', err.message);
  }

  registerIpc();
  createWindow();
  createTray();

  // Keep the startup entry in sync (e.g. if the portable exe was moved).
  if (engine.settings.launchAtLogin && !process.env.MYIDM_STATE_DIR) applyLaunchAtLogin(true);

  if (process.env.MYIDM_SMOKE === '1') {
    const out = process.env.MYIDM_SMOKE_OUT || path.join(os.tmpdir(), 'myidm-smoke.png');
    mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
      const msg = event && event.message !== undefined ? event.message : message;
      const lvl = event && event.level !== undefined ? event.level : level;
      const src = event && event.sourceId !== undefined ? `${event.sourceId}:${event.lineNumber}` : `${sourceId}:${line}`;
      log(`[renderer:${lvl}] ${msg} (${src})`);
    });
    mainWindow.webContents.on('did-fail-load', (...args) => log('did-fail-load', args.slice(1).join(' ')));
    mainWindow.webContents.on('render-process-gone', (_e, details) => log('render-process-gone', JSON.stringify(details)));
    setTimeout(async () => {
      log('smoke window state: visible=' + mainWindow.isVisible() + ' startHidden=' + startHidden);
      const smokeJs = process.env.MYIDM_SMOKE_JS;
      if (smokeJs && fs.existsSync(smokeJs)) {
        try {
          const code = fs.readFileSync(smokeJs, 'utf8');
          const result = await mainWindow.webContents.executeJavaScript(code, true);
          if (result !== undefined) log('smoke script result:', typeof result === 'string' ? result : JSON.stringify(result));
          await new Promise((r) => setTimeout(r, Number(process.env.MYIDM_SMOKE_SETTLE || 600)));
        } catch (err) {
          log('smoke script failed:', err && err.message);
        }
      }
      try {
        const img = await mainWindow.webContents.capturePage();
        fs.writeFileSync(out, img.toPNG());
        log('smoke screenshot written to', out);
      } catch (err) {
        log('smoke capture failed', err && err.message);
      }
      isQuitting = true;
      app.quit();
    }, Number(process.env.MYIDM_SMOKE_DELAY || 3500));
  }

  // Push updates to the renderer
  let prevStatuses = new Map();
  updateTimer = setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    try {
      const snap = buildSnapshot();
      mainWindow.webContents.send('engine:update', snap);
      // notify on completions that happened since the last tick
      for (const item of snap.items) {
        const prev = prevStatuses.get(item.id);
        if (prev && prev !== 'completed' && item.status === 'completed' && engine.settings.notifyOnComplete !== false) {
          try {
            if (Notification.isSupported()) {
              new Notification({ title: 'Download complete', body: item.fileName || 'File downloaded' }).show();
            }
          } catch {
            /* ignore */
          }
        }
      }
      prevStatuses = new Map(snap.items.map((i) => [i.id, i.status]));
    } catch {
      /* ignore */
    }
  }, 400);

  // Clipboard monitor (like IDM's "clipboard monitoring")
  try {
    lastClipboard = clipboard.readText() || '';
  } catch {
    lastClipboard = '';
  }
  clipboardTimer = setInterval(() => {
    try {
      if (!engine || !engine.settings.clipboardWatch) return;
      const text = (clipboard.readText() || '').trim();
      if (!text || text === lastClipboard) return;
      lastClipboard = text;
      if (text.length > 2048 || /\s/.test(text)) return;
      let u;
      try {
        u = new URL(text);
      } catch {
        return;
      }
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
      if (!u.hostname.includes('.')) return;
      if (engine.tasks.size && [...engine.tasks.values()].some((t) => t.url === text)) return;
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('clipboard:url', text);
    } catch {
      /* ignore */
    }
  }, 900);
}

async function shutdown() {
  if (updateTimer) clearInterval(updateTimer);
  if (clipboardTimer) clearInterval(clipboardTimer);
  updateTimer = null;
  clipboardTimer = null;
  try {
    if (engine) await engine.shutdown();
  } catch (err) {
    log('engine shutdown error:', err.message);
  }
  try {
    if (api) await api.close();
  } catch {
    /* ignore */
  }
  try {
    if (tray) tray.destroy();
  } catch {
    /* ignore */
  }
  tray = null;
}

if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(bootstrap).catch((err) => {
    log('fatal startup error:', err && err.stack ? err.stack : err);
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else showMainWindow();
  });

  app.on('window-all-closed', () => {
    app.quit();
  });

  app.on('before-quit', (e) => {
    isQuitting = true;
    if (readyToQuit) return;
    e.preventDefault();
    shutdown()
      .catch(() => {})
      .finally(() => {
        readyToQuit = true;
        app.quit();
        setTimeout(() => app.exit(0), 2500).unref?.();
      });
  });
}

process.on('uncaughtException', (err) => {
  log('uncaughtException:', err && err.stack ? err.stack : err);
});
process.on('unhandledRejection', (err) => {
  log('unhandledRejection:', err && err.stack ? err.stack : err);
});
