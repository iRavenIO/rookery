import { Context } from 'cordis'
import { expect, onTestFinished, test, vi } from 'vitest'
import { Agents } from '@iraven/rookery-host-agents'
import * as chat from '@iraven/rookery-host-chat'
import { OdinFailure } from '@iraven/rookery-host-odin'
import { SessionLog } from '@iraven/rookery-host-session-log'
import { folder, linkStub, profileStub } from '../../../../tests/support.ts'

async function start() {
  const ctx = new Context()
  const link = linkStub()
  let list = async () => ['chat']
  ctx.provide('profile', profileStub(await folder(onTestFinished)) as never)
  ctx.provide('link', link as never)
  ctx.provide('odin.models', { list: () => list() } as never)
  await ctx.plugin(SessionLog)
  await ctx.plugin(Agents)
  await ctx.plugin(chat, { agent: 'two-pieces' })
  onTestFinished(() => ctx.fiber.dispose())
  const log = ctx['session-log']
  let go = () => {}
  ctx.agents.register({
    id: 'two-pieces',
    name: 'Two pieces',
    async *run({ id: turn, session, text, model, signal }) {
      await log.add(session, 'person.message', { turn, text, agent: 'two-pieces', model })
      yield { type: 'text', text: 'one ' }
      await new Promise<void>((resolve) => {
        go = resolve
        signal.addEventListener('abort', () => resolve())
      })
      if (signal.aborted) return
      yield { type: 'text', text: 'two' }
      await log.add(session, 'model.message', { turn, text: 'one two', model })
      yield { type: 'done' }
    },
  })
  return { ctx, link, go: () => go(), models: (next: typeof list) => (list = next) }
}

test('sends into a new chat, tells every step as an event, and reads it back', async () => {
  const { link, go } = await start()
  const { session, turn } = await link.call('chat.send', { model: 'chat', text: '  Hello  ' })
  await vi.waitFor(() => expect(link.events.at(-1)?.body).toEqual({ kind: 'text', session, turn, from: 0, text: 'one ' }))
  expect(await link.call('chat.read', { session })).toMatchObject({ live: { turn, text: 'one ' }, n: link.n })
  go()
  await vi.waitFor(() => expect(link.events.at(-1)?.body).toMatchObject({ kind: 'record', record: { kind: 'model.message' } }))
  expect(link.events.map(({ body }) => (body.kind === 'text' ? [body.from, body.text] : body.record.kind))).toEqual([
    'session.started',
    'person.message',
    [0, 'one '],
    [4, 'two'],
    'model.message',
  ])
  const read = await link.call('chat.read', { session })
  expect(read.live).toBeUndefined()
  expect(read.records).toHaveLength(3)
  expect(await link.call('chat.list')).toMatchObject([{ id: session, title: 'Hello' }])
})

test('stops a turn', async () => {
  const { link } = await start()
  const { session } = await link.call('chat.send', { model: 'chat', text: 'Hello' })
  await vi.waitFor(() => expect(link.events.at(-1)?.body.kind).toBe('text'))
  expect(await link.call('chat.stop', { session })).toEqual({ stopped: true })
  expect(link.events.at(-1)?.body).toMatchObject({ record: { kind: 'turn.stopped', body: { text: 'one ', by: 'person' } } })
})

test('refuses what is not there and tells why models cannot be listed', async () => {
  const { link, models } = await start()
  const session = '00000000-0000-0000-0000-000000000000'
  await expect(link.call('chat.read', { session })).rejects.toMatchObject({ code: 'not_found' })
  await expect(link.call('chat.send', { session, model: 'chat', text: 'x' })).rejects.toMatchObject({ code: 'not_found' })
  await expect(link.call('chat.send', { agent: 'none', model: 'chat', text: 'x' })).rejects.toMatchObject({ code: 'not_found' })
  await expect(link.call('chat.read', { session: '../../etc' })).rejects.toThrow()
  await expect(link.call('chat.send', { model: 'chat', text: '   ' })).rejects.toThrow()
  expect(await link.call('chat.models')).toEqual(['chat'])
  models(async () => {
    throw new OdinFailure({ code: 'unreachable', message: 'Odin cannot be reached.' })
  })
  await expect(link.call('chat.models')).rejects.toMatchObject({ code: 'unreachable', message: 'Odin cannot be reached.' })
})
