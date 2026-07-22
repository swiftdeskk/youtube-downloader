const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // Window
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close'),
  onMaximizeChange: (cb) => {
    const handler = (_e, val) => cb(val);
    ipcRenderer.on('window:maximized', handler);
    return () => ipcRenderer.removeListener('window:maximized', handler);
  },

  // Video info
  getVideoInfo: (url) => ipcRenderer.invoke('video:get-info', url),

  // Download
  startDownload: (params) => ipcRenderer.invoke('download:start', params),
  cancelDownload: () => ipcRenderer.send('download:cancel'),
  onDownloadProgress: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('download:progress', handler);
    return () => ipcRenderer.removeListener('download:progress', handler);
  },

  // yt-dlp self-update status (fires true while updating, false when done)
  onYtdlpUpdating: (cb) => {
    const handler = (_e, val) => cb(val);
    ipcRenderer.on('ytdlp:updating', handler);
    return () => ipcRenderer.removeListener('ytdlp:updating', handler);
  },

  // Folder dialog
  selectFolder: () => ipcRenderer.invoke('dialog:select-folder'),
  selectCookiesFile: () => ipcRenderer.invoke('dialog:select-cookies-file'),

  // Shell
  openFolder: (p) => ipcRenderer.send('shell:open-folder', p),
  showInFolder: (p) => ipcRenderer.send('shell:show-in-folder', p),

  // History
  getHistory: () => ipcRenderer.invoke('history:get'),
  clearHistory: () => ipcRenderer.invoke('history:clear'),
  removeFromHistory: (id) => ipcRenderer.invoke('history:remove', id),

  // Settings
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (s) => ipcRenderer.invoke('settings:save', s),

  // App icon (returns base64 data URL or null)
  getIcon: () => ipcRenderer.invoke('app:get-icon'),
});
