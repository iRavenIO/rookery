import { mkdir, open, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Context, Service, type Component, type Fiber } from 'cordis'

declare module 'cordis' {
  interface Context {
    profile: Profile
  }
}

export interface PluginEntry {
  name: string
  plugin: Component
  config?: object
}

export interface ProfileConfig {
  dir: string
  /** What a Host loads when the profile says nothing else. */
  plugins: PluginEntry[]
}

interface Settings {
  plugins?: Record<string, { on?: boolean; config?: object }>
}

/** Where this system keeps the data of a program. */
export function defaultDir(system: string = process.platform, env: NodeJS.ProcessEnv = process.env): string {
  if (env['ROOKERY_PROFILE']) return env['ROOKERY_PROFILE']
  if (system === 'darwin') return join(homedir(), 'Library', 'Application Support', 'Rookery')
  if (system === 'win32') return join(env['APPDATA'] ?? join(homedir(), 'AppData', 'Roaming'), 'Rookery')
  return join(env['XDG_CONFIG_HOME'] || join(homedir(), '.config'), 'Rookery')
}

const BEAT = 5000

const missing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT'

function alive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

export class Profile extends Service {
  readonly dir: string
  private readonly config: ProfileConfig
  private readonly own: () => Context
  private readonly loaded = new Map<string, Fiber | undefined>()

  constructor(ctx: Context, config: ProfileConfig) {
    super(ctx, 'profile')
    this.config = config
    this.dir = config.dir
    this.own = () => ctx
  }

  async *[Service.init]() {
    await mkdir(this.dir, { recursive: true, mode: 0o700 })
    yield await this.lock()
  }

  /** Loads the plugins of the list, except those the person switched off. One that fails does not stop the others. */
  async load(): Promise<void> {
    const settings = (await this.read<Settings>('profile')) ?? {}
    for (const { name, plugin, config } of this.config.plugins) {
      const wish = settings.plugins?.[name]
      if (wish?.on === false) {
        this.loaded.set(name, undefined)
        continue
      }
      const fiber = this.own().plugin(plugin, { ...config, ...wish?.config }) as Fiber
      this.loaded.set(name, fiber)
      const settled = await fiber.settle()
      if (settled.state === 'FAILED') {
        console.error(`The plugin ${name} failed:`, settled.reason instanceof Error ? settled.reason.message : 'unknown')
      }
    }
  }

  list(): { name: string; state: string }[] {
    return [...this.loaded].map(([name, fiber]) => ({ name, state: fiber ? fiber.state : 'OFF' }))
  }

  /** What a plugin keeps under its own name. */
  async read<T>(name: string): Promise<T | undefined> {
    try {
      return JSON.parse(await readFile(this.file(name), 'utf8')) as T
    } catch (error) {
      if (missing(error)) return undefined
      throw new Error(`${this.file(name)} cannot be read`)
    }
  }

  async write(name: string, value: unknown): Promise<void> {
    const next = `${this.file(name)}.next`
    await writeFile(next, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 })
    await rename(next, this.file(name))
  }

  private file(name: string) {
    if (!/^[a-z][a-z0-9.-]*$/.test(name)) throw new Error('not a name of a file')
    return join(this.dir, `${name}.json`)
  }

  /**
   * Two Hosts on one profile would write into the same logs. A lock counts while its program lives and touches it: after
   * a power cut another program can have the old number.
   */
  private async lock() {
    const path = join(this.dir, 'host.lock')
    for (let tried = 0; ; tried++) {
      try {
        const file = await open(path, 'wx', 0o600)
        await file.write(String(process.pid))
        await file.close()
        const beat = setInterval(() => void utimes(path, new Date(), new Date()).catch(() => {}), BEAT).unref()
        return () => {
          clearInterval(beat)
          return rm(path, { force: true })
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
        const pid = Number(await readFile(path, 'utf8').catch(() => ''))
        const touched = await stat(path).then(({ mtimeMs }) => mtimeMs, () => 0)
        if (tried > 0 || (alive(pid) && Date.now() - touched < 3 * BEAT)) throw new Error('Rookery is running already with this profile.')
        await rm(path, { force: true })
      }
    }
  }
}

export default Profile
