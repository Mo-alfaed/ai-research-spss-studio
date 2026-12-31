const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('studioUpdater', {
  isDesktop: true,
  getVersion: () => ipcRenderer.invoke('updater:get-version'),
  checkForUpdates: (githubRepo, autoDownload) =>
    ipcRenderer.invoke('updater:check', githubRepo, Boolean(autoDownload)),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  quitAndInstall: () => ipcRenderer.invoke('updater:install'),
  onStatus: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('updater:status', listener);
    return () => ipcRenderer.removeListener('updater:status', listener);
  },
});
