import { Context, Service } from 'cordis'
import {
  ACCEPTS,
  BYE,
  PROTOCOL,
  type Args,
  type ByeCode,
  type ClientFrame,
  type ClientWire,
  type HostFrame,
  type LinkEvents,
  type Results,
  type schemas,
} from '@iraven/rookery-contract'

export type LinkStatus =
  | { is: 'connecting' }
  | { is: 'ready' }
  | { is: 'broken' }
  /** The Host said no, and trying again would change nothing. */
  | { is: 'refused'; code: ByeCode; message: string }

export interface ClientLinkConfig {
  /** Makes a new connection. */
  open(): ClientWire
  secret: string
  kind: 'window' | 'browser' | 'local'
  /** The waits between tries, in milliseconds. */
  waits?: number[]
}

export class CallError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

interface Waiting {
  done(value: unknown): void
  fail(error: Error): void
  item?(value: unknown): void
}

interface Follow {
  id: number
  /** The last number seen. Undefined until the first connection is ready. */
  after: number | undefined
  handlers: Set<{ event(body: never): void; reset(): void }>
}

type AskHandler = (body: unknown, signal: AbortSignal) => Promise<unknown>

/** A value that the Host keeps: read once, then changed by events. */
export interface Watched<T> {
  get(): T | undefined
  subscribe(listener: () => void): () => void
}

const FINAL: ByeCode[] = ['version', 'secret', 'bad_frame']

export class ClientLink extends Service {
  private readonly own: () => Context
  private status: LinkStatus = { is: 'connecting' }
  private readonly config: ClientLinkConfig
  private wire: ClientWire | undefined
  private next = 1
  private tries = 0
  private epoch: string | undefined
  private timer: ReturnType<typeof setTimeout> | undefined
  private over = false
  private readonly waiting = new Map<number, Waiting>()
  private readonly unsent: ClientFrame[] = []
  private readonly follows = new Map<string, Follow>()
  private readonly watched = new Map<string, Watched<unknown>>()
  private readonly asks = new Map<string, { kind: string; body: unknown; control: AbortController; taken: boolean }>()
  /** Answers the Host has not confirmed. Given again when it asks again. */
  private readonly answered = new Map<string, unknown>()
  private readonly askHandlers = new Map<string, AskHandler>()
  private readonly listeners = new Set<() => void>()

  constructor(ctx: Context, config: ClientLinkConfig) {
    super(ctx, 'link')
    this.config = config
    this.own = () => ctx
  }

  *[Service.init]() {
    this.connect()
    yield () => {
      this.over = true
      clearTimeout(this.timer)
      this.wire?.close()
      this.drop('closed', 'The page was closed.')
    }
  }

  /** How the connection stands. */
  readonly state: Watched<LinkStatus> = {
    get: () => this.status,
    subscribe: (listener) => {
      this.listeners.add(listener)
      return () => void this.listeners.delete(listener)
    },
  }

  /** Calls a method of a Host service. Waits for the connection when there is none yet. */
  call<S extends keyof Results, M extends keyof Results[S] & keyof (typeof schemas)[S]>(
    service: S,
    method: M,
    args: Args<S, M>,
  ): Promise<Results[S][M]>
  call(service: string, method: string, args: unknown): Promise<unknown>
  call(service: string, method: string, args: unknown): Promise<unknown> {
    return new Promise((done, fail) => this.start(service, method, args, { done, fail }))
  }

  /** Calls a method that answers with a stream. Leaving the loop, or the signal, cancels it at the Host. */
  async *stream(service: string, method: string, args: unknown, signal?: AbortSignal): AsyncGenerator<unknown, void> {
    const items: unknown[] = []
    let ended = false
    let error: Error | undefined
    let wake = () => {}
    const step = (change: () => void) => (change(), wake())
    const id = this.start(service, method, args, {
      item: (value) => step(() => items.push(value)),
      done: () => step(() => (ended = true)),
      fail: (reason) => step(() => ((error = reason), (ended = true))),
    })
    const cancel = () => {
      if (!ended && this.waiting.has(id)) this.send({ t: 'cancel', id })
    }
    signal?.addEventListener('abort', cancel, { once: true })
    if (signal?.aborted) cancel()
    try {
      while (true) {
        while (items.length) yield items.shift()
        if (error) throw error
        if (ended) return
        await new Promise<void>((resolve) => (wake = resolve))
      }
    } finally {
      signal?.removeEventListener('abort', cancel)
      cancel()
    }
  }

  /**
   * Follows an event until the plugin is unloaded. `reset` is called when events were lost for good, such as after the
   * Host was started again: the state must be read anew.
   */
  follow<K extends keyof LinkEvents>(event: K, handler: (body: LinkEvents[K]) => void, reset?: () => void): () => void
  follow(event: string, handler: (body: any) => void, reset?: () => void): () => void
  follow(event: string, handler: (body: never) => void, reset?: () => void): () => void {
    return this.followFor(this.ctx, event, handler, reset)
  }

  private followFor(ctx: Context, event: string, handler: (body: never) => void, reset: () => void = () => {}): () => void {
    return ctx.fiber.effect(() => {
      const one = { event: handler, reset }
      let follow = this.follows.get(event)
      if (!follow) {
        follow = { id: this.next++, after: this.seen, handlers: new Set() }
        this.follows.set(event, follow)
        if (this.status.is === 'ready') this.sub(event, follow)
      }
      follow.handlers.add(one)
      return () => {
        follow.handlers.delete(one)
        if (follow.handlers.size) return
        this.follows.delete(event)
        if (this.status.is === 'ready') this.send({ t: 'cancel', id: follow.id })
      }
    }, `link.follow(${event})`)
  }

  /** One value for all who ask for the same one. The method gives it, the event replaces it. */
  watch<K extends keyof LinkEvents>(service: string, method: string, event: K): Watched<LinkEvents[K]> {
    const key = `${service}.${method}`
    const kept = this.watched.get(key)
    if (kept) return kept as Watched<LinkEvents[K]>
    let value: LinkEvents[K] | undefined
    let changes = 0
    const listeners = new Set<() => void>()
    const set = (next: LinkEvents[K]) => {
      value = next
      changes++
      listeners.forEach((listener) => listener())
    }
    const read = () => {
      const before = changes
      void this.call(service, method, {}).then(
        (next) => before === changes && set(next as LinkEvents[K]),
        (error: CallError) => error.code === 'broken' && read(),
      )
    }
    const watched: Watched<LinkEvents[K]> = {
      get: () => value,
      subscribe: (listener) => {
        listeners.add(listener)
        return () => void listeners.delete(listener)
      },
    }
    this.watched.set(key, watched)
    this.followFor(this.own(), event, set, read)
    read()
    return watched
  }

  /** Answers the Host's questions of one kind. A question that came before is given to the handler too. */
  answer(kind: string, handler: AskHandler): () => void {
    return this.ctx.fiber.effect(() => {
      if (this.askHandlers.has(kind)) throw new Error(`questions of the kind ${kind} are answered already`)
      this.askHandlers.set(kind, handler)
      for (const [id, ask] of this.asks) if (ask.kind === kind) this.give(id)
      return () => void this.askHandlers.delete(kind)
    }, `link.answer(${kind})`)
  }

  /** The number of the last event that was seen on any follow. */
  private seen: number | undefined

  private set(status: LinkStatus) {
    this.status = status
    this.listeners.forEach((listener) => listener())
  }

  private connect() {
    let ready = false
    let greeted = false
    const wire = this.config.open()
    this.wire = wire
    wire.onFrame((frame) => {
      if (this.wire !== wire) return
      if (!greeted) {
        greeted = true
        if (frame.t !== 'hello') return this.refuse('hello_expected', 'The Host did not say hello.')
        if (!ACCEPTS.includes(frame.protocol)) {
          return this.refuse('version', `This window speaks version ${ACCEPTS.join(', ')} of the link, the Host ${frame.protocol}.`)
        }
        return wire.send({ t: 'hello', protocol: PROTOCOL, kind: this.config.kind, can: ['ask'], secret: this.config.secret })
      }
      if (frame.t === 'bye') {
        if (FINAL.includes(frame.code)) this.refuse(frame.code, frame.message)
        return
      }
      if (frame.t === 'ready') {
        ready = true
        return this.ready(frame)
      }
      if (ready) this.take(frame)
    })
    wire.onClose(() => {
      if (this.wire !== wire) return
      this.wire = undefined
      this.drop('broken', 'The connection was lost.')
      if (this.over || this.status.is === 'refused') return
      if (ready || this.tries > 0) this.set({ is: 'broken' })
      const waits = this.config.waits ?? [100, 250, 500, 1000, 2000]
      this.timer = setTimeout(() => this.connect(), waits[Math.min(this.tries++, waits.length - 1)])
    })
  }

  private refuse(code: ByeCode, message: string) {
    const wire = this.wire
    this.wire = undefined
    this.set({ is: 'refused', code, message })
    this.drop(code, message)
    for (const frame of this.unsent.splice(0)) if (frame.t === 'call') this.fail(frame.id, code, message)
    wire?.close(code)
  }

  private ready({ epoch, n, asks }: Extract<HostFrame, { t: 'ready' }>) {
    this.tries = 0
    const other = this.epoch !== undefined && this.epoch !== epoch
    this.epoch = epoch
    if (other || this.seen === undefined) this.seen = n
    for (const id of [...this.asks.keys(), ...this.answered.keys()]) if (!asks.includes(id)) this.settled(id)
    this.set({ is: 'ready' })
    for (const [event, follow] of this.follows) {
      if (other) follow.after = n
      this.sub(event, follow)
    }
    for (const frame of this.unsent.splice(0)) this.wire?.send(frame)
    if (other) for (const { handlers } of this.follows.values()) handlers.forEach((handler) => handler.reset())
  }

  private sub(event: string, follow: Follow) {
    follow.after ??= this.seen ?? 0
    this.wire?.send({ t: 'sub', id: follow.id, event, after: follow.after })
  }

  private take(frame: HostFrame) {
    switch (frame.t) {
      case 'event': {
        const follow = this.follows.get(frame.name)
        if (!follow || frame.n <= (follow.after ?? 0)) return
        follow.after = frame.n
        this.seen = Math.max(this.seen ?? 0, frame.n)
        return follow.handlers.forEach((handler) => handler.event(frame.body as never))
      }
      case 'reset': {
        for (const follow of this.follows.values()) {
          if (follow.id !== frame.id) continue
          follow.after = frame.n
          this.seen = Math.max(this.seen ?? 0, frame.n)
          follow.handlers.forEach((handler) => handler.reset())
        }
        return
      }
      case 'item':
        return this.waiting.get(frame.id)?.item?.(frame.value)
      case 'ok':
      case 'end': {
        const waiting = this.waiting.get(frame.id)
        this.waiting.delete(frame.id)
        return waiting?.done(frame.t === 'ok' ? frame.value : undefined)
      }
      case 'err':
        return this.fail(frame.id, frame.code, frame.message)
      case 'ask':
        if (this.answered.has(frame.id)) return this.send({ t: 'answer', id: frame.id, value: this.answered.get(frame.id) })
        if (!this.asks.has(frame.id)) {
          this.asks.set(frame.id, { kind: frame.kind, body: frame.body, control: new AbortController(), taken: false })
        }
        return this.give(frame.id)
      case 'settled':
        return this.settled(frame.id)
    }
  }

  private settled(id: string) {
    this.asks.get(id)?.control.abort()
    this.asks.delete(id)
    this.answered.delete(id)
  }

  private give(id: string) {
    const ask = this.asks.get(id)
    const handler = ask && this.askHandlers.get(ask.kind)
    if (!ask || !handler || ask.taken) return
    ask.taken = true
    handler(ask.body, ask.control.signal).then(
      (value) => {
        if (!this.asks.delete(id)) return
        this.answered.set(id, value)
        if (this.status.is === 'ready') this.send({ t: 'answer', id, value })
      },
      () => (ask.taken = false),
    )
  }

  private start(service: string, method: string, args: unknown, waiting: Waiting): number {
    const id = this.next++
    this.waiting.set(id, waiting)
    if (this.status.is === 'refused') this.fail(id, this.status.code, this.status.message)
    else this.send({ t: 'call', id, service, method, args })
    return id
  }

  private send(frame: ClientFrame) {
    if (this.status.is === 'ready') this.wire?.send(frame)
    else this.unsent.push(frame)
  }

  private fail(id: number, code: string, message: string) {
    const waiting = this.waiting.get(id)
    this.waiting.delete(id)
    waiting?.fail(new CallError(code, message))
  }

  /** What was sent and not answered may have been done or not; only the caller can tell. */
  private drop(code: string, message: string) {
    const unsent = new Set(this.unsent.flatMap((frame) => ('id' in frame ? [frame.id] : [])))
    for (const id of [...this.waiting.keys()]) if (this.over || !unsent.has(id)) this.fail(id, code, message)
  }
}

/** Connects over a WebSocket. */
export function socket(url: string): ClientWire {
  const ws = new WebSocket(url)
  return {
    send: (frame) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(frame))
    },
    close: (code) => ws.close(code ? BYE[code] : 1000, code),
    onFrame: (listener) => ws.addEventListener('message', (event) => listener(JSON.parse(String(event.data)) as HostFrame)),
    onClose: (listener) => ws.addEventListener('close', () => listener()),
  }
}
