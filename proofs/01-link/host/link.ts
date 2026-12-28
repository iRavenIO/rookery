import { createServer, type Server } from 'node:http'
import { readFile } from 'node:fs/promises'
import { Context, Service } from 'cordis'
import { WebSocketServer, type WebSocket } from 'ws'
import type { Frame, Method } from '../contract.ts'

declare module 'cordis' {
  interface Context {
    link: HostLink
  }
}

export interface LinkConfig {
  port: number
  secret: string
  files: Record<string, { path: string; type: string }>
}

function isStream(x: unknown): x is AsyncIterable<unknown> {
  return typeof x === 'object' && x !== null && Symbol.asyncIterator in x
}

export class HostLink extends Service {
  private methods = new Map<string, Method>()
  private server!: Server
  port = 0
  ready!: Promise<void>
  private config: LinkConfig

  constructor(ctx: Context, config: LinkConfig) {
    super(ctx, 'link')
    this.config = config
  }

  *[Service.init]() {
    this.server = createServer(async (req, res) => {
      const file = this.config.files[new URL(req.url ?? '', 'http://x').pathname]
      if (!file) return void res.writeHead(404).end()
      res.writeHead(200, { 'content-type': file.type, 'cache-control': 'no-store' }).end(await readFile(file.path))
    })
    const sockets = new WebSocketServer({ noServer: true })
    this.server.on('upgrade', (req, socket, head) => {
      const url = new URL(req.url ?? '', 'http://x')
      if (url.pathname !== '/link' || url.searchParams.get('secret') !== this.config.secret) return socket.destroy()
      sockets.handleUpgrade(req, socket, head, (ws) => this.serve(ws))
    })
    this.ready = new Promise((resolve) => {
      this.server.listen(this.config.port, '127.0.0.1', () => {
        this.port = (this.server.address() as { port: number }).port
        resolve()
      })
    })
    yield () => {
      for (const ws of sockets.clients) ws.terminate()
      this.server.close()
    }
  }

  expose(ctx: Context, service: string, methods: Record<string, Method>) {
    return ctx.fiber.effect(() => {
      for (const [name, method] of Object.entries(methods)) this.methods.set(`${service}.${name}`, method)
      return () => {
        for (const name of Object.keys(methods)) this.methods.delete(`${service}.${name}`)
      }
    }, `link.expose(${service})`)
  }

  private serve(ws: WebSocket) {
    const running = new Map<number, AbortController>()
    const send = (frame: Frame) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(frame))
    ws.on('close', () => running.forEach((c) => c.abort()))
    ws.on('message', async (data) => {
      let frame: Frame
      try {
        frame = JSON.parse(String(data))
      } catch {
        return ws.close(1003)
      }
      if (frame.t === 'cancel') return void running.get(frame.id)?.abort()
      if (frame.t !== 'call') return
      const { id } = frame
      const method = this.methods.get(`${frame.service}.${frame.method}`)
      if (!method) return void send({ t: 'err', id, code: 'not_open', message: `${frame.service}.${frame.method} is not open` })
      const control = new AbortController()
      running.set(id, control)
      try {
        const result = await method(frame.args, control.signal)
        if (isStream(result)) {
          for await (const value of result) {
            if (control.signal.aborted) break
            send({ t: 'item', id, value })
          }
          send({ t: 'end', id })
        } else {
          send({ t: 'ok', id, value: result })
        }
      } catch (e) {
        send({ t: 'err', id, code: 'failed', message: e instanceof Error ? e.message : String(e) })
      } finally {
        running.delete(id)
      }
    })
  }
}
