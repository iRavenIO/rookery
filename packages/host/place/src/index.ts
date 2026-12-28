import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Context, Service } from 'cordis'
import type {} from '@iraven/rookery-host-profile'
import type { Vault } from './vaults.ts'

export * from './vaults.ts'

declare module 'cordis' {
  interface Context {
    place: Place
  }
}

export interface PlaceConfig {
  kind: 'desktop' | 'server'
  vault: Vault
  /** Tells the shell where the Host listens. Without a shell the address goes into a file. */
  opened?: (port: number) => void
}

export class Place extends Service {
  static inject = ['profile']
  readonly kind: 'desktop' | 'server'
  readonly system = process.platform
  readonly folders: boolean
  readonly window: boolean
  private readonly config: PlaceConfig
  private readonly address: string

  constructor(ctx: Context, config: PlaceConfig) {
    super(ctx, 'place')
    this.config = config
    this.kind = config.kind
    this.folders = this.window = config.kind === 'desktop'
    this.address = join(ctx.profile.dir, 'address')
  }

  async *[Service.init]() {
    // A Host that was killed leaves its address behind.
    await rm(this.address, { force: true })
    yield () => rm(this.address, { force: true })
  }

  secret(name: string): Promise<string | undefined> {
    return this.config.vault.get(name)
  }

  /** True when the value is still there after the Host was started again. */
  keep(name: string, value: string): Promise<boolean> {
    return this.config.vault.set(name, value)
  }

  forget(name: string): Promise<void> {
    return this.config.vault.delete(name)
  }

  /** The address holds the secret of this start, so it is never printed: only the owner of the profile can read it. */
  async opened(port: number, secret: string): Promise<void> {
    if (this.config.opened) return this.config.opened(port)
    await writeFile(this.address, `http://127.0.0.1:${port}/#secret=${secret}\n`, { mode: 0o600 })
    console.log(`Rookery listens on 127.0.0.1:${port}. Open the address in ${this.address}`)
  }
}

export default Place
