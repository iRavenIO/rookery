import { Context } from 'cordis'
import { expect, onTestFinished, test } from 'vitest'
import * as agentBasic from '@iraven/rookery-host-agent-basic'
import type { Agent, AgentEvent } from '@iraven/rookery-host-agents'
import { OdinFailure } from '@iraven/rookery-host-odin'
import { SessionLog } from '@iraven/rookery-host-session-log'
import { folder, profileStub } from '../../../../tests/support.ts'

type Stream = (model: string, messages: unknown[], signal: AbortSignal) => AsyncGenerator<string, unknown>

async function start(stream: Stream) {
  const ctx = new Context()
  let agent!: Agent
  ctx.provide('profile', profileStub(await folder(onTestFinished)) as never)
  ctx.provide('agents', { register: (one: Agent) => void (agent = one) } as never)
  ctx.provide('odin.models', { stream } as never)
  await ctx.plugin(SessionLog)
  await ctx.plugin(agentBasic)
  onTestFinished(() => ctx.fiber.dispose())
  const log = ctx['session-log']
  const session = await log.start()
  const control = new AbortController()
  const run = async (text: string, seen: (event: AgentEvent) => void = () => {}) => {
    const events: AgentEvent[] = []
    for await (const event of agent.run({ id: `turn-${text}`, session, text, model: 'chat', signal: control.signal })) {
      events.push(event)
      seen(event)
    }
    return events
  }
  return { log, session, run, control, records: async () => (await log.read(session)).slice(1) }
}

test('writes the question, passes the pieces on, writes the answer', async () => {
  const asked: unknown[] = []
  const { run, records } = await start(async function* (model, messages) {
    asked.push([model, structuredClone(messages)])
    yield 'Good '
    yield 'day'
    return { input: 3, output: 2 }
  })
  expect(await run('Hello')).toEqual([{ type: 'text', text: 'Good ' }, { type: 'text', text: 'day' }, { type: 'done' }])
  await run('Again')
  expect(await records()).toMatchObject([
    { kind: 'person.message', body: { text: 'Hello', agent: 'basic', model: 'chat' } },
    { kind: 'model.message', body: { turn: 'turn-Hello', text: 'Good day', usage: { input: 3, output: 2 } } },
    { kind: 'person.message' },
    { kind: 'model.message' },
  ])
  expect(asked[1]).toEqual(['chat', [{ role: 'user', content: 'Hello' }, { role: 'assistant', content: 'Good day' }, { role: 'user', content: 'Again' }]])
})

test('keeps what arrived before a failure', async () => {
  const failure = { code: 'broken', message: 'It broke.' } as const
  const { run, records } = await start(async function* () {
    yield 'Half'
    throw new OdinFailure(failure)
  })
  expect((await run('Hello')).at(-1)).toEqual({ type: 'failed', failure })
  expect((await records()).at(-1)).toMatchObject({ kind: 'model.failed', body: { text: 'Half', failure } })
})

test('keeps what arrived before it was stopped', async () => {
  const { run, records, control } = await start(async function* (_, __, signal) {
    yield 'Half'
    if (!signal.aborted) yield ' too much'
    return undefined
  })
  await run('Hello', () => control.abort('person'))
  expect((await records()).at(-1)).toMatchObject({ kind: 'turn.stopped', body: { text: 'Half', by: 'person' } })
})
