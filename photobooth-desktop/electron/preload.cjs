const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('boothApi', {
  bootstrap: () => ipcRenderer.invoke('app:bootstrap'),
  startupSync: () => ipcRenderer.invoke('app:startupSync'),

  verifyLicense: (payload) => ipcRenderer.invoke('license:verify', payload),
  recheckLicense: () => ipcRenderer.invoke('license:recheck'),
  clearLicense: () => ipcRenderer.invoke('license:clear'),

  verifyAdminPin: (pin) => ipcRenderer.invoke('admin:verifyPin', { pin }),
  changeAdminPin: (payload) => ipcRenderer.invoke('admin:changePin', payload),

  listFrames: () => ipcRenderer.invoke('frames:list'),
  syncWebFrames: (options = {}) => ipcRenderer.invoke('frames:syncWeb', options),
  toggleFrameVisibility: (frameKey) => ipcRenderer.invoke('frames:toggleVisibility', { frameKey }),
  saveCustomFrame: (payload) => ipcRenderer.invoke('frames:saveCustom', payload),
  duplicateCustomFrame: (id) => ipcRenderer.invoke('frames:duplicateCustom', { id }),
  deleteCustomFrame: (id) => ipcRenderer.invoke('frames:deleteCustom', { id }),

  saveLocalCategory: (payload) => ipcRenderer.invoke('categories:saveLocal', payload),
  deleteLocalCategory: (id) => ipcRenderer.invoke('categories:deleteLocal', { id }),

  saveComposedPhoto: (payload) => ipcRenderer.invoke('photos:saveComposed', payload),
  openPhotoShare: (url) => ipcRenderer.invoke('photos:openShare', { url }),
  listSavedPhotos: (options = {}) => ipcRenderer.invoke('photos:list', options),
  deleteSavedPhoto: (payload) => ipcRenderer.invoke('photos:delete', payload),
  downloadSavedPhoto: (id, format) => ipcRenderer.invoke('photos:download', { id, format }),

  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  pickDirectory: (field) => ipcRenderer.invoke('settings:pickDirectory', { field }),
  openFolder: (target, dateFolder = '') => ipcRenderer.invoke('system:openFolder', { target, dateFolder }),
  toggleFullscreen: () => ipcRenderer.invoke('system:toggleFullscreen'),
  isFullscreen: () => ipcRenderer.invoke('system:isFullscreen'),
  getStats: () => ipcRenderer.invoke('stats:get'),
});
