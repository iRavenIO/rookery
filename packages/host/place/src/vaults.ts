/** Where secrets are kept. */
export interface Vault {
  get(name: string): Promise<string | undefined>
  /** True when the value outlives this Host. */
  set(name: string, value: string): Promise<boolean>
  delete(name: string): Promise<void>
}

export function memory(values = new Map<string, string>()): Vault {
  return {
    get: async (name) => values.get(name),
    set: async (name, value) => (values.set(name, value), false),
    delete: async (name) => void values.delete(name),
  }
}

/** `odin.key` is read from `ROOKERY_ODIN_KEY`. A value that is set here lives in memory: a program cannot keep one there. */
export function environment(env: NodeJS.ProcessEnv = process.env): Vault {
  const own = memory()
  const forgotten = new Set<string>()
  return {
    get: async (name) => (await own.get(name)) ?? (forgotten.has(name) ? undefined : env[`ROOKERY_${name.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`]),
    set: own.set,
    delete: async (name) => {
      forgotten.add(name)
      await own.delete(name)
    },
  }
}

export type ToShell =
  | { t: 'opened'; port: number }
  | { t: 'failed'; message: string }
  | { t: 'secret'; id: number; do: 'get' | 'set' | 'delete'; name: string; value?: string }
export type FromShell = { t: 'secret'; id: number; value?: string; kept?: boolean } | { t: 'start'; secret: string } | { t: 'stop' }

/** The two ends of a parent process and its child. */
export interface Pipe {
  send(message: ToShell): void
  on(listener: (message: FromShell) => void): void
}

/** The keychain of the system, which the shell opens. Where there is none, the value stays in memory. */
export function keychain(shell: Pipe): Vault {
  const own = memory()
  const waiting = new Map<number, (answer: Extract<FromShell, { t: 'secret' }>) => void>()
  let next = 1
  shell.on((message) => {
    if (message.t !== 'secret') return
    waiting.get(message.id)?.(message)
    waiting.delete(message.id)
  })
  const ask = (what: 'get' | 'set' | 'delete', name: string, value?: string) =>
    new Promise<Extract<FromShell, { t: 'secret' }>>((resolve) => {
      const id = next++
      waiting.set(id, resolve)
      shell.send({ t: 'secret', id, do: what, name, ...(value !== undefined && { value }) })
    })
  return {
    get: async (name) => (await own.get(name)) ?? (await ask('get', name)).value,
    set: async (name, value) => {
      await own.set(name, value)
      return (await ask('set', name, value)).kept === true
    },
    delete: async (name) => {
      await own.delete(name)
      await ask('delete', name)
    },
  }
}
