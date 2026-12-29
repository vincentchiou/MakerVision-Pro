const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('makerAPI', {
  openFolder: () => ipcRenderer.invoke('dialog:open-folder'),
  openFiles: () => ipcRenderer.invoke('dialog:open-files'),
  scanFolder: (folderPath, recursive = false) => ipcRenderer.invoke('fs:scan-folder', folderPath, recursive),
  getFileStat: (filePath) => ipcRenderer.invoke('fs:get-file-stat', filePath),
  getNativeThumb: (filePath) => ipcRenderer.invoke('fs:get-native-thumb', filePath),
  listSubdirs: (dirPath) => ipcRenderer.invoke('fs:list-subdirs', dirPath),
  getQuickFolders: () => ipcRenderer.invoke('fs:get-quick-folders'),
  readBuffer: (filePath) => ipcRenderer.invoke('fs:read-buffer', filePath),
  readText: (filePath) => ipcRenderer.invoke('fs:read-text', filePath),
  showInExplorer: (filePath) => ipcRenderer.invoke('fs:show-in-explorer', filePath),
  getDiagnostics: () => ipcRenderer.invoke('system:get-diagnostics'),
  runSystemCheck: () => ipcRenderer.invoke('system:run-ps-check'),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  onExternalFile: (cb) => ipcRenderer.on('open-external-file', (_evt, filePath) => cb(filePath))
});
