const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kioskApi', {
  status: () => ipcRenderer.invoke('kiosk:status'),
  authorize: (accessToken) => ipcRenderer.invoke('kiosk:authorize', accessToken),
  action: (action, payload) => ipcRenderer.invoke('kiosk:action', action, payload),
  image: (route) => ipcRenderer.invoke('kiosk:image', route),
  savePhoto: (format, bytes) => ipcRenderer.invoke('kiosk:save-photo', format, bytes),
});
