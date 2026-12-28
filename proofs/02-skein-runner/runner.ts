import { spawn } from 'node:child_process'
import { open, readdir } from 'node:fs/promises'
import { join } from 'node:path'

export interface RunEvent {
  seq: number
  type: string
  line?: number
  [key: string]: unknown
}

export interface RunResult {
  run_id: string | null
  status: string
  exit_status: number
  folder: string | null
  [key: string]: unknown
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function* follow(file: string, done: () => boolean): AsyncGenerator<RunEvent> {
  let handle
  while (!handle) {
    try {
      handle = await open(file, 'r')
    } catch {
      if (done()) return
      await sleep(50)
    }
  }
  let position = 0
  let rest = ''
  try {
    for (;;) {
      const finished = done()
      const { bytesRead, buffer } = await handle.read(Buffer.alloc(65536), 0, 65536, position)
      if (bytesRead) {
        position += bytesRead
        const parts = (rest + buffer.subarray(0, bytesRead).toString('utf8')).split('\n')
        rest = parts.pop() ?? ''
        for (const part of parts) if (part) yield JSON.parse(part)
        continue
      }
      if (finished) return
      await sleep(50)
    }
  } finally {
    await handle.close()
  }
}

export function run(skein: string, project: string, flow: string, inputs: Record<string, string>) {
  const args = ['run', flow, '--json', ...Object.entries(inputs).flatMap(([k, v]) => ['--input', `${k}=${v}`])]
  const runs = join(project, '.runs')
  let exited = false
  let out = ''
  const result = (async (): Promise<RunResult> => {
    const child = spawn(skein, args, { cwd: project, stdio: ['ignore', 'pipe', 'ignore'] })
    child.stdout.on('data', (d) => (out += d))
    await new Promise((resolve, reject) => child.on('close', resolve).on('error', reject))
    exited = true
    return JSON.parse(out)
  })()
  const events = (async function* (): AsyncGenerator<RunEvent> {
    const before = new Set(await readdir(runs).catch(() => [] as string[]))
    let folder: string | undefined
    while (!folder) {
      folder = (await readdir(runs).catch(() => [] as string[])).find((name) => !before.has(name))
      if (!folder) {
        if (exited) return
        await sleep(50)
      }
    }
    yield* follow(join(runs, folder, 'journal.jsonl'), () => exited)
  })()
  return { events, result }
}
