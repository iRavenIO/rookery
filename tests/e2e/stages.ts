import { spawn, type ChildProcess } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron, chromium, type Browser, type ElectronApplication, type Page } from 'playwright-core'
import { vi } from 'vitest'

const root = fileURLToPath(new URL('../../', import.meta.url))
export const screens = join(root, 'docs/screens/phase-1')

/** A place where a person meets Rookery. */
export interface Stage {
  readonly page: Page
  /** Everything that the programs printed. */
  readonly printed: string
  open(): Promise<Page>
  close(): Promise<void>
  /** Ends the Host as a crash would, and comes back to a page that is connected again. */
  crash(): Promise<Page>
}

export const lockedBy = async (profile: string) => Number(await readFile(join(profile, 'host.lock'), 'utf8'))

const { NODE_OPTIONS: _, ELECTRON_RUN_AS_NODE: __, ...clean } = process.env

/** The Host alone, started with the Node of the system, and a plain browser. */
export function plain(profile: string): Stage {
  let host: ChildProcess | undefined
  let browser: Browser | undefined
  let page: Page | undefined
  let printed = ''
  const start = async () => {
    const from = printed.length
    host = spawn(process.execPath, [join(root, 'dist/host/main.js')], { env: { ...clean, ROOKERY_PROFILE: profile }, stdio: ['ignore', 'pipe', 'pipe'] })
    host.stdout!.on('data', (data) => (printed += String(data)))
    host.stderr!.on('data', (data) => (printed += String(data)))
    await vi.waitFor(() => {
      if (!printed.slice(from).includes('Open the address')) throw new Error(`the Host has not started: ${printed}`)
    }, 15_000)
    return (await readFile(join(profile, 'address'), 'utf8')).trim()
  }
  const end = async (signal: NodeJS.Signals) => {
    const gone = new Promise((resolve) => host!.once('exit', resolve))
    host!.kill(signal)
    await gone
  }
  const show = async (address: string) => {
    browser ??= await chromium.launch({ executablePath: process.env['CHROME'] ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] })
    await page?.close()
    page = await browser.newPage({ viewport: { width: 1200, height: 760 } })
    await page.goto(address)
    return page
  }
  return {
    get page() {
      return page!
    },
    get printed() {
      return printed
    },
    open: async () => show(await start()),
    async close() {
      await browser?.close()
      browser = page = undefined
      await end('SIGTERM')
    },
    async crash() {
      await end('SIGKILL')
      return show(await start())
    },
  }
}

/** The app: Electron starts the Host and opens the window. */
export function desktop(profile: string): Stage {
  let app: ElectronApplication | undefined
  let page: Page | undefined
  let printed = ''
  return {
    get page() {
      return page!
    },
    get printed() {
      return printed
    },
    async open() {
      // In a program of Node this package is the path of Electron. It fetches Electron the first time.
      const executablePath = createRequire(import.meta.url)('electron') as string
      app = await _electron.launch({
        executablePath,
        args: ['--no-sandbox', join(root, 'apps/desktop')],
        env: { ...clean, ROOKERY_PROFILE: profile, ROOKERY_PLAINTEXT_SECRETS: '1' } as Record<string, string>,
      })
      app.process().stdout!.on('data', (data) => (printed += String(data)))
      app.process().stderr!.on('data', (data) => (printed += String(data)))
      page = await app.firstWindow()
      return page
    },
    async close() {
      await app!.close()
    },
    async crash() {
      process.kill(await lockedBy(profile), 'SIGKILL')
      await page!.getByText('Connecting again').waitFor()
      await page!.getByText('Connecting again').waitFor({ state: 'detached' })
      return page!
    },
  }
}
