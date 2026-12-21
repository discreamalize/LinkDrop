const { contextBridge, ipcRenderer, webUtils } = require('electron')
contextBridge.exposeInMainWorld('desktop', {
  call: (type, data) => {
    if (type !== 'share') return ipcRenderer.invoke('linkdrop', type, data)
  },
  share: (files) =>
    ipcRenderer.invoke(
      'linkdrop',
      'share',
      files.map((f) => webUtils.getPathForFile(f)),
    ),
})
