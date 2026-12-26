const { contextBridge, ipcRenderer, webUtils } = require('electron')

contextBridge.exposeInMainWorld('desktop', {
  state: () => ipcRenderer.invoke('state'),
  call: (name, body) => ipcRenderer.invoke('call', name, body),
  drop: (file) => ipcRenderer.invoke('call', 'add', { folder: webUtils.getPathForFile(file) }),
  onState: (listener) => {
    const handler = (_, state) => listener(state)
    ipcRenderer.on('state', handler)
    return () => ipcRenderer.off('state', handler)
  },
})
