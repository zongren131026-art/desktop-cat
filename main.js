const { app, BrowserWindow, ipcMain, Menu, Tray, nativeImage, screen } = require('electron')
const path = require('node:path')
const fs = require('node:fs')

const WIN_W = 380
const WIN_H = 380
const EDGE_MARGIN = 40

let win = null
let tray = null
let dragState = null
let walkAnim = null

const stateFile = () => path.join(app.getPath('userData'), 'window.json')

function loadPosition() {
  try {
    return JSON.parse(fs.readFileSync(stateFile(), 'utf8'))
  } catch {
    return null
  }
}

function savePosition() {
  if (!win || win.isDestroyed()) return
  const [x, y] = win.getPosition()
  try {
    fs.writeFileSync(stateFile(), JSON.stringify({ x, y }))
  } catch {
    /* 位置存不下来不影响使用 */
  }
}

function defaultPosition() {
  const { workArea } = screen.getPrimaryDisplay()
  return {
    x: workArea.x + workArea.width - WIN_W - EDGE_MARGIN,
    y: workArea.y + workArea.height - WIN_H - 8,
  }
}

function clampToScreen(pos) {
  const { workArea } = screen.getPrimaryDisplay()
  return {
    x: Math.min(Math.max(pos.x, workArea.x), workArea.x + workArea.width - WIN_W),
    y: Math.min(Math.max(pos.y, workArea.y), workArea.y + workArea.height - WIN_H),
  }
}

function createWindow() {
  const pos = clampToScreen(loadPosition() || defaultPosition())

  win = new BrowserWindow({
    width: WIN_W,
    height: WIN_H,
    x: pos.x,
    y: pos.y,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  win.setAlwaysOnTop(true, 'floating')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  // 默认整窗穿透，渲染进程根据鼠标是否压在猫身上来开关
  win.setIgnoreMouseEvents(true, { forward: true })
  win.loadFile('src/index.html')

  win.webContents.on('console-message', (_event, level, message, line, source) => {
    console.log('[renderer]', message, `${source}:${line}`)
  })
  win.webContents.on('did-fail-load', (_event, code, desc, url) => {
    console.log('[load-fail]', code, desc, url)
  })

  win.on('closed', () => { win = null })
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'assets', 'trayTemplate.png'))
  icon.setTemplateImage(true)
  tray = new Tray(icon)
  tray.setToolTip('桌面猫')
  tray.setContextMenu(Menu.buildFromTemplate([
    {
      label: '显示 / 隐藏',
      click: () => {
        if (!win) return
        if (win.isVisible()) win.hide()
        else win.show()
      },
    },
    {
      label: '回到右下角',
      click: () => {
        if (!win) return
        const p = defaultPosition()
        win.setPosition(p.x, p.y)
        savePosition()
      },
    },
    { type: 'separator' },
    { label: '退出', click: () => app.quit() },
  ]))
}

ipcMain.on('set-ignore', (_event, ignore) => {
  if (!win || win.isDestroyed()) return
  if (ignore) win.setIgnoreMouseEvents(true, { forward: true })
  else win.setIgnoreMouseEvents(false)
})

ipcMain.on('drag-start', (_event, point) => {
  if (!win || win.isDestroyed()) return
  stopWalkAnim(false)
  const [wx, wy] = win.getPosition()
  dragState = { px: point.x, py: point.y, wx, wy }
  win.setIgnoreMouseEvents(false)
})

ipcMain.on('drag-move', (_event, point) => {
  if (!win || win.isDestroyed() || !dragState) return
  const x = Math.round(dragState.wx + point.x - dragState.px)
  const y = Math.round(dragState.wy + point.y - dragState.py)
  win.setPosition(x, y)
})

ipcMain.on('drag-end', () => {
  if (!win || win.isDestroyed()) return
  dragState = null
  win.setIgnoreMouseEvents(true, { forward: true })
  savePosition()
})

function stopWalkAnim(notify = true) {
  if (!walkAnim) return false
  clearInterval(walkAnim)
  walkAnim = null
  if (notify && win && !win.isDestroyed()) win.webContents.send('walk-end')
  return true
}

ipcMain.on('walk', (_event, dir) => {
  if (!win || win.isDestroyed() || dragState) return
  stopWalkAnim(false)

  const { workArea } = screen.getPrimaryDisplay()
  let [x, y] = win.getPosition()
  const step = (dir < 0 ? -1 : 1) * 1.1
  const stopAt = Date.now() + 3000 + Math.random() * 2500

  walkAnim = setInterval(() => {
    if (!win || win.isDestroyed()) {
      stopWalkAnim(false)
      return
    }
    x += step
    const minX = workArea.x
    const maxX = workArea.x + workArea.width - WIN_W
    const hitEdge = x <= minX || x >= maxX

    if (hitEdge || Date.now() > stopAt) {
      x = Math.min(Math.max(x, minX), maxX)
      win.setPosition(Math.round(x), y)
      savePosition()
      stopWalkAnim(true)
      return
    }
    win.setPosition(Math.round(x), y)
  }, 16)
})

ipcMain.on('walk-stop', () => {
  if (stopWalkAnim(true)) savePosition()
})

ipcMain.on('open-menu', () => {
  if (!win || win.isDestroyed()) return
  Menu.buildFromTemplate([
    { label: '投喂', click: () => win.webContents.send('action', 'feed') },
    { label: '摸摸', click: () => win.webContents.send('action', 'pet') },
    { label: '睡觉 / 叫醒', click: () => win.webContents.send('action', 'toggle-sleep') },
    { label: '静音 / 取消静音', click: () => win.webContents.send('action', 'toggle-mute') },
    { type: 'separator' },
    { label: '退出', click: () => app.quit() },
  ]).popup({ window: win })
})

const gotLock = app.requestSingleInstanceLock()

if (!gotLock) {
  app.quit()
} else {
  app.whenReady().then(() => {
    if (app.dock) app.dock.hide()
    createWindow()
    createTray()

    app.on('activate', () => {
      if (!win) createWindow()
      else win.show()
    })
  })

  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', savePosition)
}
