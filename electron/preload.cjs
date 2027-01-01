const { contextBridge, ipcRenderer, webFrame } = require('electron');
const on = (name) => (f) => { const g = (_, v) => f(v); ipcRenderer.on(name, g); return () => ipcRenderer.removeListener(name, g); };
contextBridge.exposeInMainWorld('bureau', {
  list: () => ipcRenderer.invoke('list'), read: (id) => ipcRenderer.invoke('read', id),
  write: (id, meta, data) => ipcRenderer.invoke('write', id, meta, data), remove: (id) => ipcRenderer.invoke('remove', id), quit: () => ipcRenderer.invoke('quit'),
  version: ipcRenderer.sendSync('version'), langues: ipcRenderer.sendSync('langues'), relancer: () => ipcRenderer.send('relancer'), zoom: (f) => webFrame.setZoomFactor(Math.min(1.5, Math.max(0.75, Number(f) || 1))),
  fullscreen: (v) => ipcRenderer.invoke('fullscreen', !!v), onFullscreen: on('fullscreen'),
  checkUpdate: () => ipcRenderer.invoke('checkUpdate'), installUpdate: () => ipcRenderer.invoke('installUpdate'), onProgress: on('progress'),
});
