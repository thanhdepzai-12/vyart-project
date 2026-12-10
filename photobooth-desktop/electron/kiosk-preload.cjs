const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kioskApi', {
  status: () => ipcRenderer.invoke('kiosk:status'),
  authorize: (details) => ipcRenderer.invoke('kiosk:authorize', details),
  action: (action, payload) => ipcRenderer.invoke('kiosk:action', action, payload),
  image: (route) => ipcRenderer.invoke('kiosk:image', route),
  print: () => ipcRenderer.invoke('kiosk:print'),
});
