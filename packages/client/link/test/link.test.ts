import { Context } from 'cordis'
import { expect, onTestFinished, test, vi } from 'vitest'
import type { ClientFrame, ClientWire, HostFrame } from '@iraven/rookery-contract'
import { ClientLink } from '@iraven/rookery-client-link/service'
import { signedIn, signedOut } from '../../../../tests/client.ts'

/** Plays the Host by hand. */
async function start() {
  const wires: { say(frame: HostFrame): void; sent: ClientFrame[]; cut(): void }[] = []
  const open = (): ClientWire => {
    let say = (_: HostFrame) => {}
    let end = () => {}
    const sent: ClientFrame[] = []
    wires.push({ sent, say: (frame) => say(frame), cut: () => end() })
    return { send: (frame) => sent.push(frame), close: () => end(), onFrame: (listener) => (say = listener), onClose: (listener) => (end = listener) }
  }
  const ctx = new Context()
  await ctx.plugin(ClientLink, { open, secret: 's', kind: 'window', waits: [1] })
  onTestFinished(() => ctx.fiber.dispose())
  const greet = (epoch = 'one', n = 0) => {
    const wire = wires.at(-1)!
    wire.say({ t: 'hello', protocol: 1, can: [] })
    wire.say({ t: 'ready', peer: 'p', epoch, n, asks: [] })
    return wire
  }
  return { ctx, wires, greet, link: ctx.get('link') as unknown as ClientLink }
}

test('says hello with its version and its secret, and sends nothing before ready', async () => {
  const { link, wires } = await start()
  void link.call('chat', 'list', {}).catch(() => {})
  const [wire] = wires
  wire!.say({ t: 'hello', protocol: 1, can: [] })
  expect(wire!.sent).toEqual([{ t: 'hello', protocol: 1, kind: 'window', can: ['ask'], secret: 's' }])
  wire!.say({ t: 'ready', peer: 'p', epoch: 'one', n: 0, asks: [] })
  expect(wire!.sent.at(-1)).toMatchObject({ t: 'call', service: 'chat', method: 'list' })
})

test('follows again from its last number, and from the new one after another start of the Host', async () => {
  const { link, wires, greet } = await start()
  const got: unknown[] = []
  let resets = 0
  link.follow('news', (body: unknown) => got.push(body), () => resets++)
  const first = greet('one', 5)
  expect(first.sent.at(-1)).toMatchObject({ t: 'sub', event: 'news', after: 5 })
  first.say({ t: 'event', n: 9, name: 'news', body: 'a' })
  first.say({ t: 'event', n: 9, name: 'news', body: 'a' })
  first.cut()
  await vi.waitFor(() => expect(wires).toHaveLength(2))
  const second = greet('one', 12)
  expect(second.sent.at(-1)).toMatchObject({ t: 'sub', after: 9 })
  second.cut()
  await vi.waitFor(() => expect(wires).toHaveLength(3))
  const third = greet('two', 1)
  expect(third.sent.at(-1)).toMatchObject({ t: 'sub', after: 1 })
  expect([got, resets]).toEqual([['a'], 1])
})

test('watches one value for all who ask, and an event that came first wins over the answer', async () => {
  const { link, greet } = await start()
  const wire = greet()
  const odin = link.watch('odin', 'state', 'odin/state')
  expect(link.watch('odin', 'state', 'odin/state')).toBe(odin)
  const call = wire.sent.find((frame) => frame.t === 'call')!
  wire.say({ t: 'event', n: 1, name: 'odin/state', body: signedIn })
  wire.say({ t: 'ok', id: call.id, value: signedOut })
  await Promise.resolve()
  expect(odin.get()).toEqual(signedIn)
})

test('a value whose first reading broke is read again', async () => {
  const { link, wires, greet } = await start()
  const first = greet()
  const odin = link.watch('odin', 'state', 'odin/state')
  first.cut()
  await vi.waitFor(() => expect(wires).toHaveLength(2))
  const second = greet()
  const call = second.sent.find((frame) => frame.t === 'call')!
  second.say({ t: 'ok', id: call.id, value: signedIn })
  await vi.waitFor(() => expect(odin.get()).toEqual(signedIn))
})

test('a plugin that is unloaded follows nothing any more', async () => {
  const { ctx, greet } = await start()
  const wire = greet()
  const fiber = ctx.plugin({ name: 'reader', inject: ['link'], apply: (own: Context) => void (own.get('link') as unknown as ClientLink).follow('news', () => {}) })
  await fiber
  const sub = wire.sent.find((frame) => frame.t === 'sub')!
  await fiber.dispose()
  expect(wire.sent.at(-1)).toEqual({ t: 'cancel', id: sub.id })
})
