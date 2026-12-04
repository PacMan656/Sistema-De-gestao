const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('patritiDesktop', {
  async scanNetwork() {
    const result = await ipcRenderer.invoke('patriti:scan-network');
    if (result.error) throw new Error(result.error);
    return result.devices;
  },
});
