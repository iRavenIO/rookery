import { request } from 'node:http'
import { Context } from 'cordis'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { WebSocket } from 'ws'
import { z } from 'zod'
import type { ClientFrame, ClientWire, HostFrame } from '@iraven/rookery-contract'
import { HostLink, type LinkConfig } from '@iraven/rookery-host-link'
import { CallError, ClientLink, type ClientLinkConfig } from '@iraven/rookery-client-link/service'

const SECRET = 'the-secret-of-this-start'
const cleanups: (() => unknown)[] = []
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

async function host(config: LinkConfig = {}, port = 0) {
  const ctx = new Context()
  await ctx.plugin(HostLink, { secret: SECRET, ...config })
  const link = ctx.get('link') as HostLink
  await link.listen(port)
  cleanups.push(() => ctx.fiber.dispose())
  return { ctx, link, port: link.port }
}

/** A Client that says exactly what a test wants. */
class Raw {
  readonly frames: HostFrame[] = []
  closed: { code: number; reason: string } | undefined
  private readonly ws: WebSocket
  private constructor(ws: WebSocket) {
    this.ws = ws
    ws.on('message', (data) => this.frames.push(JSON.parse(String(data)) as HostFrame))
    ws.on('close', (code, reason) => (this.closed = { code, reason: String(reason) }))
  }
  static async open(port: number) {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/link`, { origin: `http://127.0.0.1:${port}` })
    const raw = new Raw(ws)
    await new Promise((resolve, reject) => ws.once('open', resolve).once('error', reject))
    cleanups.push(() => ws.terminate())
    return raw
  }
  static async ready(port: number) {
    const raw = await Raw.open(port)
    raw.hello()
    await raw.until('ready')
    return raw
  }
  send(frame: unknown) {
    this.ws.send(typeof frame === 'string' ? frame : JSON.stringify(frame))
  }
  hello(change: object = {}) {
    this.send({ t: 'hello', protocol: 1, kind: 'browser', can: ['ask'], secret: SECRET, ...change })
  }
  until<T extends HostFrame['t']>(t: T, count = 1) {
    return vi.waitFor(() => {
      const found = this.frames.filter((frame) => frame.t === t)
      if (found.length < count) throw new Error(`no ${t} yet: ${JSON.stringify(this.frames)}`)
      return found as Extract<HostFrame, { t: T }>[]
    })
  }
  end() {
    return vi.waitFor(() => {
      if (!this.closed) throw new Error('still open')
      return this.closed
    })
  }
}

function socketTo(port: number): ClientWire & { cut(): void } {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/link`, { origin: `http://127.0.0.1:${port}` })
  ws.on('error', () => {})
  return {
    send: (frame) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(frame)),
    close: () => ws.close(),
    onFrame: (listener) => ws.on('message', (data) => listener(JSON.parse(String(data)) as HostFrame)),
    onClose: (listener) => ws.on('close', listener),
    cut: () => ws.terminate(),
  }
}

async function client(open: () => ClientWire, config: Partial<ClientLinkConfig> = {}) {
  const ctx = new Context()
  await ctx.plugin(ClientLink, { open, secret: SECRET, kind: 'browser', waits: [20], ...config })
  cleanups.push(() => ctx.fiber.dispose())
  const link = ctx.get('link') as unknown as ClientLink
  return { ctx, link, status: () => link.state.get()!.is }
}

const upgrade = (port: number, headers: Record<string, string>, path = '/link') =>
  new Promise<number>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', ...headers } })
    req.on('response', (res) => resolve(res.statusCode ?? 0))
    req.on('upgrade', (res, socket) => (socket.destroy(), resolve(res.statusCode ?? 0)))
    req.on('error', reject)
    req.end()
  })

const page = (port: number, headers: Record<string, string>) =>
  new Promise<number>((resolve, reject) => {
    request({ host: '127.0.0.1', port, path: '/', headers }, (res) => (res.resume(), resolve(res.statusCode ?? 0))).on('error', reject).end()
  })

describe('who is let in', () => {
  test('Host and Origin are checked before the secret', async () => {
    const { port } = await host()
    const good = { host: `127.0.0.1:${port}`, origin: `http://127.0.0.1:${port}` }
    expect(await upgrade(port, good)).toBe(101)
    expect(await upgrade(port, { host: `evil.example:${port}`, origin: `http://evil.example:${port}` })).toBe(403)
    expect(await upgrade(port, { ...good, origin: 'http://evil.example' })).toBe(403)
    expect(await upgrade(port, { host: good.host })).toBe(403)
    expect(await upgrade(port, good, '/other')).toBe(404)
    expect(await page(port, { host: `evil.example:${port}` })).toBe(403)
  })

  test('a wrong secret is refused with a reason', async () => {
    const { port } = await host()
    const raw = await Raw.open(port)
    raw.hello({ secret: 'wrong' })
    expect(await raw.until('bye')).toMatchObject([{ code: 'secret' }])
    expect((await raw.end()).code).toBe(4003)
    expect(raw.frames.some((frame) => frame.t === 'ready')).toBe(false)
  })

  test('the Client stops trying after a wrong secret', async () => {
    const { port } = await host()
    let opened = 0
    const { link, status } = await client(() => (opened++, socketTo(port)), { secret: 'wrong' })
    await expect(link.call('chat', 'list', {})).rejects.toMatchObject({ code: 'secret' })
    expect(status()).toBe('refused')
    await new Promise((resolve) => setTimeout(resolve, 80))
    expect(opened).toBe(1)
  })

  test('each side says hello first, and another version ends the connection with a reason', async () => {
    const { port } = await host()
    const raw = await Raw.open(port)
    expect(await raw.until('hello')).toMatchObject([{ protocol: 1, can: ['call', 'stream', 'follow', 'ask'] }])
    expect(raw.frames[0]!.t).toBe('hello')
    raw.hello({ protocol: 7, somethingNew: true })
    const [bye] = await raw.until('bye')
    expect(bye).toEqual({ t: 'bye', code: 'version', message: 'This Host speaks version 1 of the link, not 7.' })
    expect((await raw.end()).code).toBe(4001)
  })

  test('the Client refuses a Host of another version', async () => {
    let say = (_: HostFrame) => {}
    const sent: ClientFrame[] = []
    const { link, status } = await client(() => ({ send: (f) => sent.push(f), close: () => {}, onFrame: (l) => (say = l), onClose: () => {} }))
    say({ t: 'hello', protocol: 2, can: [] })
    expect(status()).toBe('refused')
    expect(link.state.get()).toMatchObject({ code: 'version', message: 'This window speaks version 1 of the link, the Host 2.' })
    expect(sent).toEqual([])
  })

  test('a call before the hello, no hello, and an unreadable frame end the connection', async () => {
    const { port } = await host({ helloWithin: 50 })
    const early = await Raw.open(port)
    early.send({ t: 'call', id: 1, service: 'a', method: 'b', args: {} })
    expect((await early.end()).code).toBe(4002)
    const silent = await Raw.open(port)
    expect((await silent.end()).code).toBe(4002)
    const noise = await Raw.ready(port)
    noise.send('{"t":')
    expect((await noise.end()).code).toBe(4000)
    const strange = await Raw.ready(port)
    strange.send({ t: 'call', id: 'one' })
    expect((await strange.end()).code).toBe(4000)
  })

  test('a connection counts only after ready, and has a peer', async () => {
    const { port, link } = await host()
    const raw = await Raw.open(port)
    await raw.until('hello')
    expect(link.peers()).toEqual([])
    raw.hello()
    const [ready] = await raw.until('ready')
    expect(link.peers()).toEqual([{ id: ready!.peer, kind: 'browser', can: ['ask'] }])
  })
})

describe.each(['socket', 'local'] as const)('calls and streams over %s', (way) => {
  async function pair() {
    const h = await host()
    const c = await client(() => (way === 'socket' ? socketTo(h.port) : h.link.local()), way === 'local' ? { secret: '' } : {})
    return { ...h, ...c, hostCtx: h.ctx, host: h.link }
  }
  const numbers = {
    name: 'numbers',
    inject: ['link'],
    apply(ctx: Context) {
      ;(ctx.get('link') as HostLink).expose(
        'numbers',
        { double: z.strictObject({ of: z.number() }), count: z.strictObject({ to: z.number() }), crash: z.strictObject({}), who: z.strictObject({}) },
        {
          double: ({ of }) => of * 2,
          async *count({ to }) {
            for (let n = 1; n <= to; n++) yield n
          },
          crash() {
            throw new Error('secret detail')
          },
          who: (_, { peer }) => peer.kind,
        },
      )
    },
  }

  test('a call, a stream, and the peer', async () => {
    const { hostCtx, link } = await pair()
    await hostCtx.plugin(numbers)
    expect(await link.call('numbers', 'double', { of: 21 })).toBe(42)
    expect(await Array.fromAsync(link.stream('numbers', 'count', { to: 3 }))).toEqual([1, 2, 3])
    expect(await link.call('numbers', 'who', {})).toBe('browser')
  })

  test('what is not open, a wrong argument and a crash are refused', async () => {
    const { hostCtx, link } = await pair()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fiber = hostCtx.plugin(numbers)
    await fiber
    await expect(link.call('files', 'read', { path: '/etc/passwd' })).rejects.toMatchObject({ code: 'not_open' })
    await expect(link.call('numbers', 'constructor', {})).rejects.toMatchObject({ code: 'not_open' })
    await expect(link.call('numbers', 'double', { of: '21' })).rejects.toMatchObject({ code: 'bad_args', message: expect.stringContaining('of') })
    await expect(link.call('numbers', 'double', { of: 1, and: 2 })).rejects.toMatchObject({ code: 'bad_args' })
    const crash = await link.call('numbers', 'crash', {}).catch((error: CallError) => error)
    expect(crash).toMatchObject({ code: 'failed' })
    expect((crash as Error).message).not.toContain('secret detail')
    await fiber.dispose()
    await expect(link.call('numbers', 'double', { of: 1 })).rejects.toMatchObject({ code: 'not_open' })
  })

  test('a stream is cancelled from the Client, even while it waits', async () => {
    const { host, link } = await pair()
    let aborted = false
    let returned = false
    host.expose('slow', { words: z.strictObject({}) }, {
      words: (_, { signal }) => {
        signal.addEventListener('abort', () => (aborted = true))
        return (async function* () {
          try {
            yield 'one'
            await new Promise((resolve) => signal.addEventListener('abort', resolve))
          } finally {
            returned = true
          }
        })()
      },
    })
    const control = new AbortController()
    const got: unknown[] = []
    for await (const word of link.stream('slow', 'words', {}, control.signal)) {
      got.push(word)
      control.abort()
    }
    expect(got).toEqual(['one'])
    await vi.waitFor(() => expect([aborted, returned]).toEqual([true, true]))
    aborted = false
    for await (const _ of link.stream('slow', 'words', {})) break
    await vi.waitFor(() => expect(aborted).toBe(true))
  })
})

describe('events', () => {
  test('are numbered, and only the followed ones come', async () => {
    const { port, link } = await host()
    const raw = await Raw.ready(port)
    raw.send({ t: 'sub', id: 1, event: 'news', after: 0 })
    raw.send({ t: 'call', id: 2, service: 'no', method: 'no', args: {} })
    await raw.until('err')
    link.publish('news', 'a')
    link.publish('other', 'b')
    link.publish('news', 'c')
    expect(await raw.until('event', 2)).toEqual([{ t: 'event', n: 1, name: 'news', body: 'a' }, { t: 'event', n: 3, name: 'news', body: 'c' }])
    raw.send({ t: 'cancel', id: 1 })
    raw.send({ t: 'call', id: 3, service: 'no', method: 'no', args: {} })
    await raw.until('err', 2)
    link.publish('news', 'd')
    const late = await Raw.ready(port)
    late.send({ t: 'sub', id: 1, event: 'news', after: 1 })
    expect((await late.until('event', 2)).map(({ n }) => n)).toEqual([3, 4])
    expect(raw.frames.filter(({ t }) => t === 'event')).toHaveLength(2)
  })

  test('none is lost and none comes twice over many breaks', async () => {
    const { port, link: from } = await host()
    let wire: ReturnType<typeof socketTo>
    const { link, status } = await client(() => (wire = socketTo(port)))
    const got: number[] = []
    let resets = 0
    link.follow('news', (n: number) => got.push(n), () => resets++)
    await vi.waitFor(() => expect(status()).toBe('ready'))
    for (let n = 1; n <= 300; n++) {
      from.publish('news', n)
      if (n % 40 === 0) wire!.cut()
      if (n % 7 === 0) await new Promise((resolve) => setTimeout(resolve, 3))
    }
    await vi.waitFor(() => expect(got).toHaveLength(300), { timeout: 5000 })
    expect(got).toEqual(Array.from({ length: 300 }, (_, k) => k + 1))
    expect(resets).toBe(0)
  })

  test('the Client is told when events are gone: too many, or another start of the Host', async () => {
    const first = await host({ keep: 3 })
    let wire: ReturnType<typeof socketTo>
    let hold = false
    const { link, status } = await client(() => {
      wire = socketTo(hold ? 1 : first.port)
      return wire
    })
    const got: string[] = []
    let resets = 0
    link.follow('news', (body: string) => got.push(body), () => resets++)
    await vi.waitFor(() => expect(status()).toBe('ready'))
    hold = true
    wire!.cut()
    await vi.waitFor(() => expect(status()).toBe('broken'))
    for (const body of ['a', 'b', 'c', 'd', 'e']) first.link.publish('news', body)
    hold = false
    await vi.waitFor(() => expect(resets).toBe(1))
    first.link.publish('news', 'f')
    await vi.waitFor(() => expect(got).toEqual(['f']))

    await first.ctx.fiber.dispose()
    await vi.waitFor(() => expect(status()).toBe('broken'))
    const second = await host({}, first.port)
    await vi.waitFor(() => expect(resets).toBe(2))
    second.link.publish('news', 'g')
    await vi.waitFor(() => expect(got).toEqual(['f', 'g']))
  })

  test('a call that was on its way fails at a break, one made during the break waits', async () => {
    const { port, link: from } = await host()
    let wire: ReturnType<typeof socketTo>
    const { link, status } = await client(() => (wire = socketTo(port)))
    from.expose('slow', { never: z.strictObject({}), now: z.strictObject({}) }, { never: () => new Promise(() => {}), now: () => 'done' })
    const never = link.call('slow', 'never', {})
    await vi.waitFor(() => expect(status()).toBe('ready'))
    wire!.cut()
    await expect(never).rejects.toMatchObject({ code: 'broken' })
    expect(await link.call('slow', 'now', {})).toBe('done')
  })
})

describe('the Host asks', () => {
  const answer = z.strictObject({ yes: z.boolean() })

  test('an ask waits for a Client and takes only a fitting answer', async () => {
    const { port, link } = await host()
    const asked = link.ask('approve', { what: 'rm' }, { answer })
    const deaf = await Raw.open(port)
    deaf.hello({ can: [] })
    await deaf.until('ready')
    const raw = await Raw.ready(port)
    const [ask] = await raw.until('ask')
    expect(ask).toMatchObject({ kind: 'approve', body: { what: 'rm' } })
    expect(deaf.frames.some(({ t }) => t === 'ask')).toBe(false)
    raw.send({ t: 'answer', id: ask!.id, value: { yes: 'maybe' } })
    raw.send({ t: 'answer', id: ask!.id, value: { yes: true } })
    expect(await asked).toEqual({ yes: true })
    expect(await raw.until('settled')).toEqual([{ t: 'settled', id: ask!.id }])
  })

  test('an ask is asked again after a break, once, and its answer arrives', async () => {
    const { port, link: from } = await host()
    let wire: ReturnType<typeof socketTo>
    let hold = false
    const { link, status } = await client(() => (wire = socketTo(hold ? 1 : port)))
    let shown = 0
    let press = (_: unknown) => {}
    link.answer('approve', () => {
      shown++
      return new Promise((resolve) => (press = resolve))
    })
    const asked = from.ask('approve', {}, { answer })
    await vi.waitFor(() => expect(shown).toBe(1))
    hold = true
    wire!.cut()
    await vi.waitFor(() => expect(status()).toBe('broken'))
    press({ yes: false })
    await new Promise((resolve) => setTimeout(resolve, 50))
    hold = false
    expect(await asked).toEqual({ yes: false })
    expect(shown).toBe(1)
  })

  test('a new Client is asked what an earlier one left open, and a second one is told when it is settled', async () => {
    const { port, link } = await host()
    const asked = link.ask('approve', {}, { answer })
    const first = await Raw.ready(port)
    await first.until('ask')
    const second = await Raw.ready(port)
    const [ask] = await second.until('ask')
    second.send({ t: 'answer', id: ask!.id, value: { yes: true } })
    expect(await asked).toEqual({ yes: true })
    await first.until('settled')
  })

  test('an ask is withdrawn by its signal and by the end of its plugin, and the Client learns it', async () => {
    const { ctx, link: from, port } = await host()
    const { link } = await client(() => socketTo(port))
    const seen: AbortSignal[] = []
    link.answer('approve', (_, signal) => (seen.push(signal), new Promise(() => {})))
    const control = new AbortController()
    const one = from.ask('approve', {}, { answer, signal: control.signal })
    let two!: Promise<unknown>
    const fiber = ctx.plugin({ name: 'asker', inject: ['link'], apply: (own: Context) => void (two = (own.get('link') as HostLink).ask('approve', {}, { answer })) })
    await fiber
    two.catch(() => {})
    await vi.waitFor(() => expect(seen).toHaveLength(2))
    control.abort()
    await expect(one).rejects.toMatchObject({ code: 'withdrawn' })
    await fiber.dispose()
    await expect(two).rejects.toMatchObject({ code: 'withdrawn' })
    await vi.waitFor(() => expect(seen.map((signal) => signal.aborted)).toEqual([true, true]))
  })
})
