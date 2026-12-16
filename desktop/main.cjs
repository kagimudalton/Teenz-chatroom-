// Amiko for Windows. The whole web app is bundled inside this program (app/ folder) and served
// to itself on a private local address, so it is a real installed app, not a website shortcut.
const { app, BrowserWindow, shell, session, desktopCapturer, Menu, ipcMain } = require('electron')
const path = require('path')
const http = require('http')
const fs = require('fs')

const PORT = 47831 // fixed so the sign-in stays remembered between launches
const ROOT = path.join(__dirname, 'app')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm' }

const startServer = () => new Promise((resolve) => {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent((req.url || '/').split('?')[0])
    let file = path.normalize(path.join(ROOT, p))
    if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end() }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(ROOT, 'index.html')
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' })
    fs.createReadStream(file).pipe(res)
  })
  server.on('error', () => server.listen(0, '127.0.0.1', () => resolve(server.address().port)))
  server.listen(PORT, '127.0.0.1', () => resolve(PORT))
})

let win
const createWindow = (port) => {
  win = new BrowserWindow({
    width: 1180, height: 780, minWidth: 420, minHeight: 600,
    backgroundColor: '#04041A', title: 'Amiko', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false },
  })
  Menu.setApplicationMenu(null)
  win.loadURL(`http://localhost:${port}/`)

  // Google sign-in opens a small popup; everything else opens in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    const host = new URL(url).hostname
    if (/(^|\.)google\.com$|firebaseapp\.com$|googleapis\.com$/.test(host)) return { action: 'allow' }
    shell.openExternal(url)
    return { action: 'deny' }
  })
}

ipcMain.handle('open-external', (_e, url) => { if (/^https:\/\//.test(String(url))) { shell.openExternal(url); return true } return false })

ipcMain.handle('focus-window', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus() } return true })

app.whenReady().then(async () => {
  if (!app.requestSingleInstanceLock()) return app.quit()
  const ses = session.defaultSession
  ses.setPermissionRequestHandler((_wc, permission, cb) => cb(['media', 'notifications', 'display-capture', 'clipboard-read', 'fullscreen'].includes(permission)))
  // Screen sharing in calls: share the main screen
  ses.setDisplayMediaRequestHandler(async (_req, cb) => {
    const sources = await desktopCapturer.getSources({ types: ['screen'] })
    cb(sources[0] ? { video: sources[0], audio: 'loopback' } : {})
  })
  const port = await startServer()
  createWindow(port)

  // Updates install themselves: checks on start and every 4 hours, installs when you close the app.
  if (app.isPackaged) {
    try {
      const { autoUpdater } = require('electron-updater')
      autoUpdater.autoInstallOnAppQuit = true
      autoUpdater.checkForUpdatesAndNotify().catch(() => {})
      setInterval(() => autoUpdater.checkForUpdatesAndNotify().catch(() => {}), 4 * 3600 * 1000)
    } catch { /* updater is optional */ }
  }
})

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })
app.on('window-all-closed', () => app.quit())
