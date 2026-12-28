import { Context } from 'cordis'
import { expect, onTestFinished, test, vi } from 'vitest'
import { Odin } from '@iraven/odin'
import { OdinFailure } from '@iraven/rookery-host-odin'
import { read } from '../../odin/src/failure.ts'
import { OdinModels } from '@iraven/rookery-host-odin-models'
import { ANSWER, KEY, fakeOdin } from '../../../../tests/fake-odin/index.ts'
import { linkStub } from '../../../../tests/support.ts'

async function start() {
  const server = await fakeOdin()
  const ctx = new Context()
  const link = linkStub()
  const client = new Odin({ baseUrl: server.url, key: KEY })
  ctx.provide('link', link as never)
  ctx.provide('odin', {
    use: (call: (client: Odin) => Promise<unknown>) => call(client).catch((error: unknown) => Promise.reject(new OdinFailure(read(error)))),
  } as never)
  await ctx.plugin(OdinModels)
  onTestFinished(async () => {
    await ctx.fiber.dispose()
    await server.close()
  })
  return { server, link, models: ctx['odin.models'] }
}
const question = [{ role: 'user' as const, content: 'Hello' }]

test('lists the names of the installation, roles first', async () => {
  const { models } = await start()
  expect(await models.list()).toEqual(['chat', 'chat.fast', 'chat.strong', 'chat.strongest', 'small', 'embed'])
})

test('streams an answer in pieces and ends with what it used', async () => {
  const { models, server } = await start()
  const pieces: string[] = []
  const answer = models.stream('chat', question, new AbortController().signal)
  let step = await answer.next()
  for (; !step.done; step = await answer.next()) pieces.push(step.value)
  expect(pieces.length).toBeGreaterThan(10)
  expect(pieces.join('')).toBe(ANSWER)
  expect(step.value).toEqual({ input: 42, output: pieces.length })
  expect(server.asked[0]).toMatchObject({ model: 'chat', messages: question, stream: true, stream_options: { include_usage: true } })
})

test('stopping ends the stream and the request at Odin', async () => {
  const { models, server } = await start()
  server.mode = 'slow'
  const control = new AbortController()
  const pieces: string[] = []
  for await (const piece of models.stream('chat', question, control.signal)) {
    pieces.push(piece)
    if (pieces.length === 3) control.abort()
  }
  expect(pieces).toHaveLength(3)
  await vi.waitFor(() => expect(server.left).toBe(1))
})

test.each([
  ['401', { code: 'signed_out' }],
  ['429', { code: 'wait', seconds: 7, message: 'Odin is busy. Wait 7 seconds.' }],
  ['ceiling', { code: 'ceiling' }],
  ['refused', { code: 'refused', message: 'Odin refused: There is no such name.' }],
] as const)('%s is told as it is and asked once', async (mode, failure) => {
  const { models, server } = await start()
  server.mode = mode
  await expect(models.stream('chat', question, new AbortController().signal).next()).rejects.toMatchObject({ failure })
  expect(server.asked).toHaveLength(1)
})

test('a stream that breaks gives its pieces first and then says so', async () => {
  const { models, server } = await start()
  server.mode = 'broken'
  const pieces: string[] = []
  const all = async () => {
    for await (const piece of models.stream('chat', question, new AbortController().signal)) pieces.push(piece)
  }
  await expect(all()).rejects.toMatchObject({ failure: { code: 'broken' } })
  expect(pieces).toHaveLength(6)
})

test('gives the usage to a Client', async () => {
  const { link } = await start()
  expect(await link.call('odin.models.usage')).toEqual({
    today: { credits: 1_240_000, calls: 18 },
    month: { credits: 31_870_000, calls: 412 },
    ceilings: [
      { of: 'user', window: 'month', usedPercent: 63, resetsAt: '2027-01-01T00:00:00Z' },
      { of: 'installation', window: 'month', usedPercent: 41, resetsAt: '2027-01-01T00:00:00Z' },
    ],
  })
})
