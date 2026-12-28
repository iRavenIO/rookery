import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { run } from './runner.ts'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const started = Date.now()
const { events, result } = run(here('.venv/bin/skein'), here('project'), 'flows/hello.skein', { name: 'Ada' })
const seen: string[] = []
let firstLineAt = 0
for await (const e of events) {
  const at = ((Date.now() - started) / 1000).toFixed(1)
  if (e.type === 'line.started' && !firstLineAt) firstLineAt = Date.now() - started
  if (e.type.startsWith('line.') || e.type.startsWith('run.')) {
    seen.push(`${e.type}${e.line ? `:${e.line}` : ''}`)
    console.log(`${at}s  ${e.type}${e.line ? `  line ${e.line}` : ''}`)
  }
}
const final = await result
const total = Date.now() - started
console.log(`final: ${final.status}, exit ${final.exit_status}, run ${final.run_id}`)
assert.equal(final.status, 'passed')
assert.ok(seen.includes('run.started'))
assert.equal(seen.filter((s) => s.startsWith('line.started')).length, 3)
assert.ok(firstLineAt < total - 1000, 'the first line was seen while the run was still going')
console.log('PASS')
