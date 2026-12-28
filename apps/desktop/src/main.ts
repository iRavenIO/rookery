import { fork, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { app, BrowserWindow, dialog, safeStorage, session } from 'electron'
import type { FromShell, ToShell } from '@iraven/rookery-host-place'
import { Keychain } from './keychain.ts'
import { mayRestart } from './restart.ts'

const profile = process.env['ROOKERY_PROFILE'] ?? join(app.getPath('appData'), 'Rookery')
app.setPath('userData', join(profile, 'shell'))

const secret = randomBytes(32).toString('base64url')
const deaths: number[] = []
let host: ChildProcess | undefined
let port = 0
let window: BrowserWindow | undefined
let quitting = false
let told = false

function startHost(keychain: Keychain) {
  // Electron carries a Node of its own. The same file runs on any other Node.
  const child = fork(join(__dirname, '../host/main.js'), [], {
    execPath: process.execPath,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', ROOKERY_PROFILE: profile, ROOKERY_PORT: String(port) },
    execArgv: [],
    windowsHide: true,
  })
  host = child
  const tell = (message: FromShell) => child.connected && child.send(message)
  child.on('message', (message: ToShell) => {
    if (message.t === 'secret') tell(keychain.answer(message))
    if (message.t === 'failed') fail(message.message)
    if (message.t === 'opened') open(message.port)
  })
  child.on('exit', () => {
    if (quitting || told) return
    if (!mayRestart(deaths, Date.now())) return fail('It stopped several times in a row.')
    setTimeout(() => quitting || startHost(keychain), 200)
  })
  tell({ t: 'start', secret })
}

function fail(message: string) {
  if (told) return
  told = true
  dialog.showErrorBox('Rookery could not start', message)
  app.quit()
}

function open(at: number) {
  // A Host that comes back on its port finds its window waiting.
  if (window && at === port) return
  port = at
  const origin = `http://127.0.0.1:${port}`
  window ??= makeWindow()
  void window.loadURL(`${origin}/#secret=${secret}`)
}

function makeWindow() {
  const made = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 360,
    minHeight: 480,
    title: 'Rookery',
    backgroundColor: '#ffffff',
    autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  })
  made.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  made.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin !== `http://127.0.0.1:${port}`) event.preventDefault()
  })
  made.on('closed', () => (window = undefined))
  return made
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })
  app.on('activate', () => {
    if (window || !port) return
    window = makeWindow()
    void window.loadURL(`http://127.0.0.1:${port}/#secret=${secret}`)
  })
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
  app.on('before-quit', (event) => {
    if (quitting) return
    quitting = true
    const child = host
    if (!child || child.exitCode !== null || child.signalCode !== null) return
    event.preventDefault()
    const late = setTimeout(() => child.kill('SIGKILL'), 5000)
    child.once('exit', () => {
      clearTimeout(late)
      app.quit()
    })
    if (child.connected) child.send({ t: 'stop' } satisfies FromShell)
    else child.kill()
  })
  void app.whenReady().then(() => {
    // A spell checker with a language fetches its word list from Google, even when it is switched off.
    session.defaultSession.setSpellCheckerLanguages([])
    session.defaultSession.setPermissionRequestHandler((_, __, answer) => answer(false))
    if (process.env['ROOKERY_PLAINTEXT_SECRETS'] === '1') safeStorage.setUsePlainTextEncryption(true)
    startHost(new Keychain(join(profile, 'shell', 'secrets.json'), safeStorage))
  })
}
