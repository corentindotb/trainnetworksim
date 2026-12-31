const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('bureau', {
  list: () => ipcRenderer.invoke('list'), read: (id) => ipcRenderer.invoke('read', id),
  write: (id, meta, data) => ipcRenderer.invoke('write', id, meta, data), remove: (id) => ipcRenderer.invoke('remove', id), quit: () => ipcRenderer.invoke('quit'),
});
