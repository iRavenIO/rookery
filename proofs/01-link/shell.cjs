const { app, BrowserWindow, utilityProcess } = require('electron')
const { randomBytes } = require('node:crypto')
const path = require('node:path')

app.commandLine.appendSwitch('no-sandbox')
app.whenReady().then(() => {
  const secret = randomBytes(16).toString('hex')
  const host = utilityProcess.fork(path.join(__dirname, 'host', 'entry.mjs'), [], {
    env: { ...process.env, ROOKERY_SECRET: secret },
    stdio: ['ignore', 'pipe', 'inherit'],
    execArgv: ['--experimental-strip-types'],
  })
  host.stdout.once('data', async (data) => {
    const url = String(data).trim()
    const win = new BrowserWindow({ show: false, webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true } })
    await win.loadURL(url)
    const deadline = Date.now() + 10000
    let text = ''
    while (Date.now() < deadline) {
      text = await win.webContents.executeJavaScript("document.getElementById('out').textContent")
      if (text.endsWith('done')) break
      await new Promise((r) => setTimeout(r, 100))
    }
    const node = await win.webContents.executeJavaScript('typeof process + "," + typeof require')
    console.log(text)
    console.log('node in the window:', node)
    console.log('electron', process.versions.electron, 'host pid', host.pid, 'main pid', process.pid)
    host.kill()
    app.exit(text.endsWith('done') && node === 'undefined,undefined' ? 0 : 1)
  })
})
