import { Context } from 'cordis'
import { expect, onTestFinished, test, vi } from 'vitest'
import { Agents, type Agent, type Turn } from '@iraven/rookery-host-agents'
import { SessionLog } from '@iraven/rookery-host-session-log'
import { folder, profileStub } from '../../../../tests/support.ts'

async function start(dir?: string) {
  const ctx = new Context()
  ctx.provide('profile', profileStub(dir ?? (await folder(onTestFinished))) as never)
  await ctx.plugin(SessionLog)
  await ctx.plugin(Agents)
  onTestFinished(() => ctx.fiber.dispose())
  const log = ctx['session-log']
  return { ctx, agents: ctx.agents, log, session: await log.start() }
}
const all = async <T>(items: AsyncIterable<T>) => {
  const got: T[] = []
  for await (const item of items) got.push(item)
  return got
}
/** An agent that only opens its turn; how it goes on is up to the test. */
const agent = (log: SessionLog, id: string, rest: (turn: Turn) => ReturnType<Agent['run']>): Agent => ({
  id,
  name: id,
  async *run(turn) {
    await log.add(turn.session, 'person.message', { turn: turn.id, text: turn.text, agent: id, model: turn.model })
    yield* rest(turn)
  },
})
const until = (signal: AbortSignal) => new Promise((resolve) => signal.addEventListener('abort', resolve))

test('an agent is a plugin: it comes and goes with its fiber', async () => {
  const { ctx, agents, log, session } = await start()
  const echo = agent(log, 'echo', async function* ({ id, session, text, model }) {
    yield { type: 'text', text }
    await log.add(session, 'model.message', { turn: id, text, model })
    yield { type: 'done' }
  })
  const fiber = ctx.plugin({ name: 'echo', inject: ['agents'], apply: (own: Context) => void own.agents.register(echo) })
  await fiber
  expect(agents.list()).toEqual([{ id: 'echo', name: 'echo' }])
  expect(() => agents.register(echo)).toThrow('already')
  expect(await all(agents.send({ session, agent: 'echo', model: 'chat', text: 'Hi' }).events)).toEqual([{ type: 'text', text: 'Hi' }, { type: 'done' }])
  await fiber.dispose()
  expect(agents.list()).toEqual([])
  expect(() => agents.send({ session, agent: 'echo', model: 'chat', text: 'Hi' })).toThrow('no agent')
})

test('one turn at a time in a session, side by side in two', async () => {
  const { agents, log, session } = await start()
  const other = await log.start()
  const seen: string[] = []
  agents.register(agent(log, 'slow', async function* ({ id, session, text, model }) {
    seen.push(`+${text}`)
    await new Promise((resolve) => setTimeout(resolve, 30))
    seen.push(`-${text}`)
    await log.add(session, 'model.message', { turn: id, text, model })
    yield { type: 'done' }
  }))
  const send = (to: string, text: string) => all(agents.send({ session: to, agent: 'slow', model: 'chat', text }).events)
  await Promise.all([send(session, 'a'), send(session, 'b'), send(other, 'c')])
  const own = seen.filter((mark) => !mark.endsWith('c'))
  expect(own).toEqual(['+a', '-a', '+b', '-b'])
  expect(seen.indexOf('+c')).toBeLessThan(seen.indexOf('-a'))
})

test('stop ends the turn, keeps what there was, and lets the next one run', async () => {
  const { agents, log, session } = await start()
  agents.register(agent(log, 'words', async function* ({ signal, text }) {
    yield { type: 'text', text: `${text} half` }
    await until(signal)
  }))
  const one = agents.send({ session, agent: 'words', model: 'chat', text: 'one' })
  const two = agents.send({ session, agent: 'words', model: 'chat', text: 'two' })
  await vi.waitFor(() => expect(log.openTurns()).toMatchObject([{ turn: one.turn }]))
  expect(await agents.stop(session)).toBe(true)
  expect(await all(one.events)).toEqual([{ type: 'text', text: 'one half' }, { type: 'stopped' }])
  await vi.waitFor(() => expect(log.openTurns()).toMatchObject([{ turn: two.turn }]))
  await agents.stop(session)
  expect(await agents.stop(session)).toBe(false)
  const stops = (await log.read(session)).filter(({ kind }) => kind === 'turn.stopped')
  expect(stops).toMatchObject([{ body: { turn: one.turn, text: 'one half', by: 'person' } }, { body: { turn: two.turn } }])
})

test('an agent that throws or forgets its end leaves no turn open', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const { agents, log, session } = await start()
  agents.register(agent(log, 'throws', async function* () {
    yield { type: 'text', text: 'so far' }
    throw new Error('bug')
  }))
  agents.register(agent(log, 'forgets', async function* () {}))
  expect((await all(agents.send({ session, agent: 'throws', model: 'chat', text: 'x' }).events)).at(-1)).toMatchObject({ type: 'failed', failure: { code: 'agent' } })
  await all(agents.send({ session, agent: 'forgets', model: 'chat', text: 'x' }).events)
  expect(log.openTurns()).toEqual([])
  expect((await log.read(session)).filter(({ kind }) => kind === 'model.failed')).toMatchObject([{ body: { text: 'so far' } }, { body: { text: '' } }])
})

test('the end of the Host is written, and a Host that was killed is made up for at the next start', async () => {
  const dir = await folder(onTestFinished)
  const first = await start(dir)
  first.agents.register(agent(first.log, 'words', async function* ({ signal }) {
    yield { type: 'text', text: 'half' }
    await until(signal)
  }))
  first.agents.send({ session: first.session, agent: 'words', model: 'chat', text: 'x' })
  await vi.waitFor(() => expect(first.log.openTurns()).toHaveLength(1))
  await new Promise((resolve) => setTimeout(resolve, 10))
  const killed = await first.log.start()
  await first.log.add(killed, 'person.message', { turn: 'k', text: 'x', agent: 'words', model: 'chat' })
  await first.ctx.fiber.dispose()
  const { log } = await start(dir)
  expect((await log.read(first.session)).at(-1)).toMatchObject({ kind: 'turn.stopped', body: { text: 'half', by: 'host' } })
  expect((await log.read(killed)).at(-1)).toMatchObject({ kind: 'turn.stopped', body: { turn: 'k', by: 'host' } })
  expect(log.openTurns()).toEqual([])
})
