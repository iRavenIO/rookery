import { appendFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Context } from 'cordis'
import { expect, onTestFinished, test } from 'vitest'
import { SessionLog } from '@iraven/rookery-host-session-log'
import { folder, profileStub } from '../../../../tests/support.ts'

async function start(dir: string) {
  const ctx = new Context()
  ctx.provide('profile', profileStub(dir) as never)
  await ctx.plugin(SessionLog)
  onTestFinished(() => ctx.fiber.dispose())
  return { ctx, log: ctx['session-log'] }
}
const ask = (turn: string, text: string) => ['person.message', { turn, text, agent: 'basic', model: 'chat' }] as const
const model = 'chat'
const failure = { code: 'broken', message: 'broke' } as const

test('one line for each record, numbered, in one file of the session', async () => {
  const dir = await folder(onTestFinished)
  const { log } = await start(dir)
  const id = await log.start()
  await Promise.all([log.add(id, ...ask('t1', 'Hello')), log.add(id, 'model.message', { turn: 't1', text: 'Hi', model, usage: { input: 1, output: 2 } })])
  const lines = (await readFile(join(dir, 'sessions', id, '000001.jsonl'), 'utf8')).trimEnd().split('\n').map((line) => JSON.parse(line) as object)
  expect(lines).toEqual(await log.read(id))
  expect(lines).toMatchObject([
    { n: 1, kind: 'session.started', body: { format: 1 } },
    { n: 2, kind: 'person.message', body: { text: 'Hello' } },
    { n: 3, kind: 'model.message', body: { text: 'Hi', usage: { input: 1, output: 2 } } },
  ])
  expect(lines[0]).toHaveProperty('at', expect.stringMatching(/^\d{4}-\d\d-\d\dT.*Z$/))
})

test('a new start finds the sessions, their titles and the turns without an end', async () => {
  const dir = await folder(onTestFinished)
  const first = await start(dir)
  const one = await first.log.start()
  await first.log.add(one, ...ask('t1', `${'long '.repeat(40)}\nsecond line`))
  await new Promise((resolve) => setTimeout(resolve, 2))
  const two = await first.log.start()
  await first.log.add(two, ...ask('t2', 'Second'))
  await first.log.add(two, 'model.message', { turn: 't2', text: 'yes', model })
  await first.ctx.fiber.dispose()
  const { log } = await start(dir)
  expect(log.list().map(({ id }) => id)).toEqual([two, one])
  expect(log.list()[1]!.title).toMatch(/^long .*…$/)
  expect(log.list()[1]!.title.length).toBeLessThanOrEqual(80)
  expect(log.openTurns()).toEqual([{ session: one, turn: 't1', model }])
})

test('half a line is stepped over and never changed', async () => {
  const dir = await folder(onTestFinished)
  const first = await start(dir)
  const id = await first.log.start()
  await first.log.add(id, ...ask('t1', 'Hello'))
  await first.ctx.fiber.dispose()
  const file = join(dir, 'sessions', id, '000001.jsonl')
  await appendFile(file, '{"n":3,"at":"2026')
  const before = await readFile(file, 'utf8')
  const { log } = await start(dir)
  await log.add(id, 'turn.stopped', { turn: 't1', text: '', model, by: 'host' })
  expect((await log.read(id)).map(({ n, kind }) => [n, kind])).toEqual([[1, 'session.started'], [2, 'person.message'], [3, 'turn.stopped']])
  expect((await readFile(file, 'utf8')).startsWith(`${before}\n`)).toBe(true)
})

test('the messages of a model are worked out from the records', async () => {
  const { log } = await start(await folder(onTestFinished))
  const id = await log.start()
  await log.add(id, ...ask('1', 'One'))
  await log.add(id, 'model.message', { turn: '1', text: 'First', model })
  await log.add(id, ...ask('2', 'Two'))
  await log.add(id, 'model.failed', { turn: '2', text: '', model, failure })
  await log.add(id, ...ask('3', 'Two again'))
  await log.add(id, 'model.failed', { turn: '3', text: 'Half', model, failure })
  await log.add(id, ...ask('4', 'Three'))
  await log.add(id, 'turn.stopped', { turn: '4', text: '', model, by: 'person' })
  await log.add(id, ...ask('5', 'Four'))
  expect(await log.messages(id)).toEqual([
    { role: 'user', content: 'One' },
    { role: 'assistant', content: 'First' },
    { role: 'user', content: 'Two again' },
    { role: 'assistant', content: 'Half' },
    { role: 'user', content: 'Three\n\nFour' },
  ])
})

test('tells who listens, until their plugin is unloaded', async () => {
  const { ctx, log } = await start(await folder(onTestFinished))
  const seen: string[] = []
  const fiber = ctx.plugin({ name: 'listener', inject: ['session-log'], apply: (own: Context) => void own['session-log'].on('record', (_, { kind }) => void seen.push(kind)) })
  await fiber
  const id = await log.start()
  await fiber.dispose()
  await log.add(id, ...ask('t', 'x'))
  expect(seen).toEqual(['session.started'])
  await expect(log.read('00000000-0000-0000-0000-000000000000')).rejects.toThrow('no such session')
})
