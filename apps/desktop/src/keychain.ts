import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { FromShell, ToShell } from '@iraven/rookery-host-place'

/** The part of Electron's `safeStorage` that is used. It holds its own key in the keychain of the system. */
export interface Sealer {
  isEncryptionAvailable(): boolean
  encryptString(text: string): Buffer
  decryptString(sealed: Buffer): string
}

/** Keeps secrets sealed in a file. Without a keychain it keeps nothing and says so. */
export class Keychain {
  private readonly path: string
  private readonly sealer: Sealer

  constructor(path: string, sealer: Sealer) {
    this.path = path
    this.sealer = sealer
  }

  answer({ id, do: what, name, value }: Extract<ToShell, { t: 'secret' }>): FromShell {
    try {
      const all = this.read()
      if (what === 'get') {
        const sealed = all[name]
        return { t: 'secret', id, ...(sealed !== undefined && { value: this.sealer.decryptString(Buffer.from(sealed, 'base64')) }) }
      }
      if (what === 'delete') {
        delete all[name]
        this.write(all)
        return { t: 'secret', id }
      }
      if (value === undefined || !this.sealer.isEncryptionAvailable()) return { t: 'secret', id, kept: false }
      this.write({ ...all, [name]: this.sealer.encryptString(value).toString('base64') })
      return { t: 'secret', id, kept: true }
    } catch {
      return { t: 'secret', id, kept: false }
    }
  }

  private read(): Record<string, string> {
    try {
      return JSON.parse(readFileSync(this.path, 'utf8')) as Record<string, string>
    } catch {
      return {}
    }
  }

  private write(all: Record<string, string>) {
    mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 })
    writeFileSync(`${this.path}.next`, JSON.stringify(all), { mode: 0o600 })
    renameSync(`${this.path}.next`, this.path)
  }
}
