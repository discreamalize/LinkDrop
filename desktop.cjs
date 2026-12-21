const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const { addresses, createService } = require('./server.cjs')
let win, service, network, directory
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    win?.restore()
    win?.focus()
  })
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', () => service?.close())
  app
    .whenReady()
    .then(start)
    .catch((err) => {
      dialog.showErrorBox('启动失败', err.message)
      app.quit()
    })
}
async function start() {
  const user = app.getPath('userData')
  const pref = path.join(user, 'directory.txt')
  directory = path.join(app.getPath('downloads'), 'LinkDrop')
  if (fs.existsSync(pref)) {
    const saved = fs.readFileSync(pref, 'utf8')
    if (fs.existsSync(saved)) directory = saved
  }
  fs.mkdirSync(directory, { recursive: true })
  const root = path.join(__dirname, 'dist')
  service = createService({ root, directory, database: path.join(user, 'history.sqlite') })
  async function connect(ip) {
    const list = addresses()
    network = list.find((i) => i.ip === ip) || list[0]
    await service.listen(network?.ip || '127.0.0.1')
  }
  await connect()
  win = new BrowserWindow({
    width: 1020,
    height: 820,
    minWidth: 780,
    minHeight: 670,
    title: '轻传 LinkDrop',
    backgroundColor: '#f5f8fd',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  win.removeMenu()
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  ipcMain.handle('linkdrop', async (e, type, data) => {
    if (e.senderFrame !== win.webContents.mainFrame) throw Error('未授权')
    if (type === 'state') return { ...(await service.state()), network, networks: addresses() }
    if (type === 'folder') {
      const result = await dialog.showOpenDialog(win, {
        properties: ['openDirectory', 'createDirectory'],
        defaultPath: directory,
      })
      if (!result.canceled) {
        directory = result.filePaths[0]
        fs.writeFileSync(pref, directory)
        service.setDir(directory)
      }
    } else if (type === 'open') {
      const message = await shell.openPath(directory)
      if (message) throw Error(message)
    } else if (type === 'network') await connect(data)
    else await service.action(type, data)
  })
  await win.loadFile(path.join(root, 'index.html'))
}
