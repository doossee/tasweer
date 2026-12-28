const { contextBridge, ipcRenderer, webUtils } = require('electron')

contextBridge.exposeInMainWorld('desktop', {
  state: () => ipcRenderer.invoke('state'),
  call: (name, body) => ipcRenderer.invoke('call', name, body),
  async drop(...files) {
    const images = files.filter((file) => file.type.startsWith('image/'))
    if (!images.length) return ipcRenderer.invoke('call', 'add', { folder: webUtils.getPathForFile(files[0]) })
    // Read at once: the file of a screenshot that is still in the corner of the screen goes away right after the drop.
    const pictures = await Promise.all(images.map(async (file) => ({ name: file.name, type: file.type, data: new Uint8Array(await file.arrayBuffer()) })))
    return ipcRenderer.invoke('call', 'show', { pictures })
  },
  onState: (listener) => {
    const handler = (_, state) => listener(state)
    ipcRenderer.on('state', handler)
    return () => ipcRenderer.off('state', handler)
  },
})
