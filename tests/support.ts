import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { z } from 'zod'

/** Gives a folder that is removed after the test. */
export async function folder(after: (cleanup: () => Promise<void>) => void): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'rookery-'))
  after(() => rm(dir, { recursive: true, force: true }))
  return dir
}

/** A profile that lives in memory. */
export function profileStub(dir = '', files: Record<string, unknown> = {}) {
  return {
    dir,
    files,
    read: async (name: string) => structuredClone(files[name]),
    write: async (name: string, value: unknown) => void (files[name] = structuredClone(value)),
  }
}

type Run = (args: any, call: { signal: AbortSignal }) => unknown

/** A link without Clients: a test calls what was opened and reads what was published. */
export function linkStub() {
  const open = new Map<string, { schema: z.ZodType; run: Run }>()
  const events: { name: string; body: any }[] = []
  return {
    events,
    get n() {
      return events.length
    },
    expose(service: string, args: Record<string, z.ZodType>, methods: Record<string, Run>) {
      for (const [name, schema] of Object.entries(args)) open.set(`${service}.${name}`, { schema, run: methods[name]! })
      return () => {}
    },
    publish: (name: string, body: unknown) => events.push({ name, body: structuredClone(body) }),
    call: async (name: string, args: unknown = {}): Promise<any> => {
      const { schema, run } = open.get(name)!
      return run(schema.parse(args), { signal: new AbortController().signal })
    },
  }
}
