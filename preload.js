const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('petAPI', {
  setIgnore: (ignore) => ipcRenderer.send('set-ignore', ignore),
  dragStart: (point) => ipcRenderer.send('drag-start', point),
  dragMove: (point) => ipcRenderer.send('drag-move', point),
  dragEnd: () => ipcRenderer.send('drag-end'),
  walk: (dir) => ipcRenderer.send('walk', dir),
  walkStop: () => ipcRenderer.send('walk-stop'),
  onWalkEnd: (callback) => ipcRenderer.on('walk-end', () => callback()),
  openMenu: () => ipcRenderer.send('open-menu'),
  onAction: (callback) => ipcRenderer.on('action', (_event, name) => callback(name)),
})
