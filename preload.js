'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args);

function subscribe(channel, cb) {
  const listener = (_event, data) => {
    try {
      cb(data);
    } catch (err) {
      console.error('listener error', err);
    }
  };
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('myidm', {
  // state
  snapshot: () => invoke('engine:snapshot'),
  appInfo: () => invoke('app:info'),

  // downloads
  isMediaUrl: (url) => invoke('engine:isMediaUrl', url),
  addDownload: (payload) => invoke('engine:add', payload),
  mediaInfo: (url) => invoke('media:info', url),
  addMedia: (payload) => invoke('media:add', payload),
  pause: (id) => invoke('engine:pause', id),
  resume: (id) => invoke('engine:resume', id),
  pauseAll: () => invoke('engine:pauseAll'),
  resumeAll: () => invoke('engine:resumeAll'),
  remove: (id, deleteFile = false) => invoke('engine:remove', { id, deleteFile }),
  clearCompleted: (deleteFiles = false) => invoke('engine:clearCompleted', deleteFiles),

  // settings & dialogs
  setSettings: (patch) => invoke('settings:set', patch),
  chooseDir: () => invoke('dialog:chooseDir'),
  chooseFile: (filters) => invoke('dialog:chooseFile', filters),

  // shell helpers
  openFile: (filePath) => invoke('shell:openFile', filePath),
  showInFolder: (filePath) => invoke('shell:showInFolder', filePath),
  openPath: (dir) => invoke('shell:openPath', dir),
  openExtensionFolder: () => invoke('app:openExtensionFolder'),
  copyText: (text) => invoke('app:copyText', text),
  openExternal: (url) => invoke('app:openExternal', url),

  // events from main
  onUpdate: (cb) => subscribe('engine:update', cb),
  onClipboardUrl: (cb) => subscribe('clipboard:url', cb),
  onOpenAdd: (cb) => subscribe('ui:open-add', cb),
});
