import { Context, Service } from 'cordis'
import type { Frame } from '../contract.ts'

declare module 'cordis' {
  interface Context {
    link: ClientLink
  }
}

interface Waiting {
  resolve(value: unknown): void
  reject(error: Error): void
  item?(value: unknown): void
}

export class ClientLink extends Service {
  private ws!: WebSocket
  private next = 1
  private waiting = new Map<number, Waiting>()
  ready!: Promise<void>
  private config: { url: string }

  constructor(ctx: Context, config: { url: string }) {
    super(ctx, 'link')
    this.config = config
  }

  *[Service.init]() {
    this.ws = new WebSocket(this.config.url)
    this.ready = new Promise((resolve, reject) => {
      this.ws.onopen = () => resolve()
      this.ws.onerror = () => reject(new Error('the Host cannot be reached'))
    })
    this.ws.onmessage = (event) => {
      const frame = JSON.parse(event.data) as Frame
      if (!('id' in frame)) return
      const w = this.waiting.get(frame.id)
      if (!w) return
      if (frame.t === 'item') return w.item?.(frame.value)
      this.waiting.delete(frame.id)
      if (frame.t === 'ok') w.resolve(frame.value)
      else if (frame.t === 'end') w.resolve(undefined)
      else if (frame.t === 'err') w.reject(Object.assign(new Error(frame.message), { code: frame.code }))
    }
    yield () => this.ws.close()
  }

  call<T>(service: string, method: string, args: unknown, item?: (value: unknown) => void): Promise<T> {
    const id = this.next++
    return new Promise<T>((resolve, reject) => {
      this.waiting.set(id, { resolve: resolve as (v: unknown) => void, reject, item })
      this.ws.send(JSON.stringify({ t: 'call', id, service, method, args } satisfies Frame))
    })
  }
}
