import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { Context, Service } from 'cordis'
import { WebSocket, WebSocketServer } from 'ws'
import type { z } from 'zod'
import {
  ACCEPTS,
  BYE,
  ClientFrame,
  PROTOCOL,
  type ByeCode,
  type ClientWire,
  type HostFrame,
  type LinkEvents,
  type Wire,
} from '@iraven/rookery-contract'
import { serveFile } from './files.ts'
import { localWires } from './local.ts'

declare module 'cordis' {
  interface Context {
    link: HostLink
  }
}

export interface LinkConfig {
  /** What a Client must show. Made here when it is not given. */
  secret?: string | undefined
  /** The folder with the built Client. */
  client?: string | undefined
  /** How many events are kept for a Client that comes back. */
  keep?: number | undefined
  /** How long a connection may take to say hello, in milliseconds. */
  helloWithin?: number | undefined
}

export interface Peer {
  readonly id: string
  readonly kind: 'window' | 'browser' | 'local'
  readonly can: readonly string[]
}

export interface Call {
  readonly peer: Peer
  readonly signal: AbortSignal
}

type ArgSchemas = Record<string, z.ZodType>
type Methods<T extends ArgSchemas> = { [M in keyof T]: (args: z.output<T[M]>, call: Call) => unknown }

interface Open {
  schema: z.ZodType
  run(args: unknown, call: Call): unknown
}

interface Ask {
  id: string
  kind: string
  body: unknown
  schema: z.ZodType
  done(value: unknown): void
}

interface Connection {
  wire: Wire<HostFrame, unknown>
  peer?: Peer
  running: Map<number, { service: string; control: AbortController }>
  follows: Map<string, number>
}

export class LinkError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

const isStream = (x: unknown): x is AsyncIterable<unknown> => typeof x === 'object' && x !== null && Symbol.asyncIterator in x
const same = (a: string, b: string) => {
  const digest = (s: string) => createHash('sha256').update(s).digest()
  return timingSafeEqual(digest(a), digest(b))
}
const MAX_FRAME = 4 * 1024 * 1024
const MAX_WAITING = 32 * 1024 * 1024

export class HostLink extends Service {
  readonly epoch = randomUUID()
  readonly secret: string
  /** The number of the last event. */
  n = 0
  port = 0
  private readonly config: LinkConfig
  private readonly methods = new Map<string, Open>()
  private readonly connections = new Set<Connection>()
  private readonly kept: { n: number; name: string; body: unknown }[] = []
  private readonly asks = new Map<string, Ask>()
  private server: Server | undefined

  constructor(ctx: Context, config: LinkConfig = {}) {
    super(ctx, 'link')
    this.config = config
    this.secret = config.secret ?? randomBytes(32).toString('base64url')
  }

  *[Service.init]() {
    yield async () => {
      const server = this.server
      this.server = undefined
      for (const connection of [...this.connections]) this.end(connection, 'closing', 'Rookery is closing.')
      if (!server) return
      const closed = new Promise((resolve) => server.close(resolve))
      server.closeAllConnections()
      await closed
    }
  }

  /** Begins to listen on this computer. Called when every plugin is loaded, so that nobody meets a Host half ready. */
  async listen(port = 0): Promise<number> {
    if (this.server) throw new Error('the link listens already')
    const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME })
    const server = createServer((req, res) => this.page(req, res))
    server.on('upgrade', (req, socket, head) => {
      const refuse = (status: string) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`)
      if (!this.hostAllowed(req)) return refuse('403 Forbidden')
      if (req.headers.origin !== `http://${req.headers.host}`) return refuse('403 Forbidden')
      if (req.url !== '/link') return refuse('404 Not Found')
      sockets.handleUpgrade(req, socket, head, (ws) => this.accept(socketWire(ws), true))
    })
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(port, '127.0.0.1', () => {
        server.off('error', reject)
        resolve()
      })
    })
    this.server = server
    this.port = (server.address() as AddressInfo).port
    return this.port
  }

  /** The Client's end of a connection inside this process. */
  local(): ClientWire {
    const [host, client] = localWires()
    this.accept(host, false)
    return client
  }

  /** Lets Clients call these methods until the plugin that opens them is unloaded. */
  expose<T extends ArgSchemas>(service: string, args: T, methods: Methods<T>) {
    return this.ctx.fiber.effect(() => {
      const names = Object.keys(args)
      for (const name of names) {
        if (this.methods.has(`${service}.${name}`)) throw new Error(`${service}.${name} is open already`)
      }
      for (const name of names) this.methods.set(`${service}.${name}`, { schema: args[name]!, run: methods[name] as Open['run'] })
      return () => {
        for (const name of names) this.methods.delete(`${service}.${name}`)
        for (const { running } of this.connections) {
          for (const one of running.values()) if (one.service === service) one.control.abort()
        }
      }
    }, `link.expose(${service})`)
  }

  /** Gives an event to every Client that follows it, now or after a break. */
  publish<K extends keyof LinkEvents>(name: K, body: LinkEvents[K]): number
  publish(name: string, body: unknown): number
  publish(name: string, body: unknown): number {
    const event = { n: ++this.n, name, body }
    this.kept.push(event)
    if (this.kept.length > (this.config.keep ?? 5000)) this.kept.shift()
    for (const { follows, wire } of this.connections) if (follows.has(name)) wire.send({ t: 'event', ...event })
    return event.n
  }

  /**
   * Asks the person through a Client. Waits as long as it takes: a Client that comes back is asked again. Rejects when
   * the signal aborts or the asking plugin is unloaded.
   */
  ask<T extends z.ZodType>(kind: string, body: unknown, options: { answer: T; signal?: AbortSignal }): Promise<z.output<T>> {
    const id = randomUUID()
    const { promise, resolve, reject } = Promise.withResolvers<z.output<T>>()
    const settle = () => {
      if (!this.asks.delete(id)) return
      for (const { peer, wire } of this.connections) if (peer?.can.includes('ask')) wire.send({ t: 'settled', id })
    }
    const release = this.ctx.fiber.effect(
      () => () => {
        settle()
        reject(new LinkError('withdrawn', 'The question was withdrawn.'))
      },
      `link.ask(${kind})`,
    )
    options.signal?.addEventListener('abort', release, { once: true })
    const ask: Ask = {
      id,
      kind,
      body,
      schema: options.answer,
      done: (value) => {
        settle()
        resolve(value as z.output<T>)
        options.signal?.removeEventListener('abort', release)
        release()
      },
    }
    this.asks.set(id, ask)
    if (options.signal?.aborted) release()
    else for (const connection of this.connections) this.put(connection, ask)
    return promise
  }

  peers(): Peer[] {
    return [...this.connections].flatMap(({ peer }) => peer ?? [])
  }

  private put({ peer, wire }: Connection, { id, kind, body }: Ask) {
    if (peer?.can.includes('ask')) wire.send({ t: 'ask', id, kind, body })
  }

  private hostAllowed(req: IncomingMessage) {
    return req.headers.host === `127.0.0.1:${this.port}` || req.headers.host === `localhost:${this.port}`
  }

  private page(req: IncomingMessage, res: ServerResponse) {
    if (!this.hostAllowed(req)) return void res.writeHead(403).end()
    void serveFile(this.config.client, req, res)
  }

  private end(connection: Connection, code: ByeCode, message: string) {
    connection.wire.send({ t: 'bye', code, message })
    connection.wire.close(code)
    this.left(connection)
  }

  private left(connection: Connection) {
    this.connections.delete(connection)
    for (const { control } of connection.running.values()) control.abort()
    connection.running.clear()
  }

  private accept(wire: Wire<HostFrame, unknown>, guarded: boolean) {
    const connection: Connection = { wire, running: new Map(), follows: new Map() }
    this.connections.add(connection)
    const late = setTimeout(
      () => connection.peer ?? this.end(connection, 'hello_expected', 'No hello came in time.'),
      this.config.helloWithin ?? 5000,
    )
    wire.onClose(() => {
      clearTimeout(late)
      this.left(connection)
    })
    wire.onFrame((raw) => {
      if (!this.connections.has(connection)) return
      const parsed = ClientFrame.safeParse(raw)
      if (!connection.peer) {
        clearTimeout(late)
        this.greet(connection, raw, parsed.data, guarded)
      } else if (parsed.success) this.take(connection, connection.peer, parsed.data)
      else this.end(connection, 'bad_frame', 'A frame could not be read.')
    })
    wire.send({ t: 'hello', protocol: PROTOCOL, can: ['call', 'stream', 'follow', 'ask'] })
  }

  private greet(connection: Connection, raw: unknown, frame: ClientFrame | undefined, guarded: boolean) {
    // A newer hello may have fields this build does not know, so the version is read before the rest.
    const loose = raw as { t?: unknown; protocol?: unknown } | null
    if (loose?.t !== 'hello') return this.end(connection, 'hello_expected', 'The first frame must be a hello.')
    if (!ACCEPTS.includes(loose.protocol as number)) {
      const spoken = typeof loose.protocol === 'number' ? loose.protocol : 'unknown'
      return this.end(connection, 'version', `This Host speaks version ${ACCEPTS.join(', ')} of the link, not ${spoken}.`)
    }
    if (frame?.t !== 'hello') return this.end(connection, 'bad_frame', 'The hello could not be read.')
    if (guarded && !same(frame.secret, this.secret)) return this.end(connection, 'secret', 'The secret is not the one of this Host.')
    connection.peer = { id: randomUUID(), kind: frame.kind, can: frame.can }
    connection.wire.send({ t: 'ready', peer: connection.peer.id, epoch: this.epoch, n: this.n, asks: [...this.asks.keys()] })
    for (const ask of this.asks.values()) this.put(connection, ask)
  }

  private take(connection: Connection, peer: Peer, frame: ClientFrame) {
    switch (frame.t) {
      case 'hello':
        return this.end(connection, 'bad_frame', 'A second hello.')
      case 'call':
        return void this.call(connection, peer, frame)
      case 'cancel':
        for (const [event, id] of connection.follows) if (id === frame.id) connection.follows.delete(event)
        return connection.running.get(frame.id)?.control.abort()
      case 'sub':
        return this.follow(connection, frame)
      case 'answer': {
        const ask = this.asks.get(frame.id)
        const value = ask?.schema.safeParse(frame.value)
        if (value?.success) ask!.done(value.data)
        return
      }
    }
  }

  private follow({ wire, follows }: Connection, { id, event, after }: Extract<ClientFrame, { t: 'sub' }>) {
    follows.set(event, id)
    const first = this.kept[0]?.n ?? this.n + 1
    if (after > this.n || after < first - 1) return wire.send({ t: 'reset', id, n: this.n })
    for (const kept of this.kept) if (kept.n > after && kept.name === event) wire.send({ t: 'event', ...kept })
  }

  private async call({ wire, running }: Connection, peer: Peer, { id, service, method, args }: Extract<ClientFrame, { t: 'call' }>) {
    const name = `${service}.${method}`
    const fail = (code: string, message: string) => wire.send({ t: 'err', id, code, message })
    const open = this.methods.get(name)
    if (!open) return fail('not_open', `${name} is not open.`)
    if (running.has(id)) return fail('bad_args', 'This number is in use.')
    const read = open.schema.safeParse(args)
    if (!read.success) {
      const issue = read.error.issues[0]
      return fail('bad_args', `${name}: ${[issue?.path.join('.'), issue?.message].filter(Boolean).join(': ')}`)
    }
    const control = new AbortController()
    running.set(id, { service, control })
    try {
      const result = await open.run(read.data, { peer, signal: control.signal })
      if (isStream(result)) await this.stream(result, control.signal, (value) => wire.send({ t: 'item', id, value }))
      if (isStream(result)) wire.send({ t: 'end', id })
      else wire.send({ t: 'ok', id, value: result ?? null })
    } catch (error) {
      if (error instanceof LinkError) fail(error.code, error.message)
      else {
        console.error(`${name} failed:`, error instanceof Error ? error.message : 'unknown')
        fail('failed', 'Something went wrong in Rookery.')
      }
    } finally {
      running.delete(id)
    }
  }

  private async stream(source: AsyncIterable<unknown>, signal: AbortSignal, item: (value: unknown) => void) {
    const steps = source[Symbol.asyncIterator]()
    const stopped = new Promise<'stopped'>((resolve) => {
      if (signal.aborted) resolve('stopped')
      signal.addEventListener('abort', () => resolve('stopped'), { once: true })
    })
    while (true) {
      const step = await Promise.race([steps.next(), stopped])
      if (step === 'stopped') return void Promise.resolve(steps.return?.()).catch(() => {})
      if (step.done) return
      item(step.value)
    }
  }
}

function socketWire(ws: WebSocket): Wire<HostFrame, unknown> {
  return {
    send: (frame) => {
      if (ws.readyState !== WebSocket.OPEN) return
      // A Client that stopped reading comes back and follows from its last number.
      if (ws.bufferedAmount > MAX_WAITING) return ws.terminate()
      ws.send(JSON.stringify(frame))
    },
    close: (code) => ws.close(code ? BYE[code] : 1000, code),
    onFrame: (listener) =>
      ws.on('message', (data, binary) => {
        let frame: unknown
        try {
          frame = binary ? undefined : JSON.parse(String(data))
        } catch {
          frame = undefined
        }
        listener(frame)
      }),
    onClose: (listener) => {
      ws.on('close', listener)
      ws.on('error', () => ws.terminate())
    },
  }
}

export default HostLink
