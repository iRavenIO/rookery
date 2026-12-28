import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

/** What the next answers of the chat route do. */
export type Mode = 'answer' | 'slow' | '401' | '429' | 'ceiling' | 'broken' | 'refused'

export interface FakeOdin {
  url: string
  mode: Mode
  /** False: the key was revoked, for every route. */
  keyWorks: boolean
  /** False, as Heimdall is today: `GET /heimdall/v1/me` refuses a key of the person's own. */
  tellsWho: boolean
  /** False: the key was made without `huginn.call`. */
  mayCall: boolean
  /** The bodies the chat route was given. */
  asked: { model: string; messages: { role: string; content: string }[]; stream: boolean }[]
  /** How many answers the caller left before their end. */
  left: number
  /** Every route that was called, and whether it came with the key. */
  calls: { route: string; withKey: boolean }[]
  close(): Promise<void>
}

export const KEY = 'odin_test_0123456789abcdef'
const LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M3 20 12 4l9 16z" fill="#0c2029"/></svg>'
export const ANSWER =
  'Rookery keeps every chat on this computer. A chat is a list of lines, and a line is never changed after it was written. You can close the app, open it again, and read on from where you were.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function body(req: IncomingMessage): Promise<unknown> {
  let text = ''
  for await (const chunk of req) text += String(chunk)
  return JSON.parse(text)
}

/** Answers the routes that phase 1 uses, in the shapes of the OpenAPI files of Odin. For tests only. */
export async function fakeOdin(port = 0): Promise<FakeOdin> {
  const json = (res: ServerResponse, status: number, value: unknown, headers = {}) =>
    res.writeHead(status, { 'content-type': 'application/json', 'odin-request-id': 'req_test', ...headers }).end(JSON.stringify(value))
  const error = (res: ServerResponse, status: number, code: string, message: string, headers = {}) =>
    json(res, status, { error: { code, message, request_id: 'req_test' } }, headers)
  /** The form of an error at the door of OpenAI. */
  const doorError = (res: ServerResponse, status: number, code: string, message: string, headers = {}) =>
    json(res, status, { error: { message, type: status === 429 ? 'rate_limit_error' : 'invalid_request_error', param: null, code } }, headers)

  async function chat(req: IncomingMessage, res: ServerResponse) {
    const asked = (await body(req)) as FakeOdin['asked'][number]
    odin.asked.push(asked)
    const { mode } = odin
    if (mode === '401') return doorError(res, 401, 'invalid_key', 'The key is unknown, revoked or expired.')
    if (mode === '429') return doorError(res, 429, 'rate_limited', 'Too many requests.', { 'retry-after': '7' })
    if (mode === 'ceiling') return doorError(res, 429, 'ceiling_reached', 'A spending ceiling is reached.')
    if (mode === 'refused') return doorError(res, 404, 'name_not_found', 'There is no such name.')
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    let gone = false
    res.on('close', () => {
      gone = true
      if (!res.writableFinished) odin.left++
    })
    const chunk = (delta: object, finish_reason: string | null, more = {}) =>
      res.write(
        `data: ${JSON.stringify({ id: 'chatcmpl-test', object: 'chat.completion.chunk', created: 1_798_400_000, model: asked.model, choices: [{ index: 0, delta, finish_reason }], ...more })}\n\n`,
      )
    chunk({ role: 'assistant', content: '' }, null)
    const words = ANSWER.match(/\S+\s*/g)!
    for (const [at, content] of words.entries()) {
      if (gone) return
      if (mode === 'broken' && at === 6) return void res.destroy()
      chunk({ content }, null)
      await wait(mode === 'slow' ? 120 : 15)
    }
    chunk({}, 'stop')
    const usage = { prompt_tokens: 42, completion_tokens: words.length, total_tokens: 42 + words.length }
    res.write(`data: ${JSON.stringify({ id: 'chatcmpl-test', object: 'chat.completion.chunk', created: 1_798_400_000, model: asked.model, choices: [], usage })}\n\n`)
    res.end('data: [DONE]\n\n')
  }

  const server = createServer((req, res) => {
    const route = `${req.method} ${new URL(req.url ?? '/', 'http://odin').pathname}`
    const withKey = req.headers.authorization === `Bearer ${KEY}`
    odin.calls.push({ route, withKey })
    if (route === 'GET /odin/v1/brand') return void json(res, 200, { name: 'iRaven', logo_url: '/logo.svg', logo_dark_url: '', color: '#ff8a5c' })
    if (route === 'GET /logo.svg') return void res.writeHead(200, { 'content-type': 'image/svg+xml' }).end(LOGO)
    const known = ['GET /heimdall/v1/me', 'GET /huginn/v1/models', 'GET /huginn/v1/usage/me', 'POST /huginn/v1/chat/completions']
    if (!known.includes(route)) return void error(res, 404, 'not_found', 'There is nothing here.')
    if (!withKey || !odin.keyWorks) return void error(res, 401, 'invalid_key', 'The key is unknown, revoked or expired.')
    if (route === known[0] ? !odin.tellsWho : !odin.mayCall) return void error(res, 403, 'forbidden', 'You may not do this.')
    if (route === known[0]) {
      return void json(res, 200, {
        id: 'usr_ada', email: 'ada@example.org', email_verified: true, display_name: 'Ada Lovelace', locale: null, role: 'member', rights: [],
        groups: [{ id: 'grp_1', name: 'Engineering' }], attributes: {}, has_password: true, has_totp: false, created_at: '2026-12-01T09:00:00Z',
      })
    }
    if (route === known[1]) {
      const names = ['small', 'embed', 'chat', 'chat.fast', 'chat.strong', 'chat.strongest']
      return void json(res, 200, { object: 'list', data: names.map((id) => ({ id, object: 'model', created: 1_798_000_000, owned_by: 'odin' })) })
    }
    if (route === known[2]) {
      return void json(res, 200, {
        today: { credits: 1_240_000, calls: 18 },
        month: { credits: 31_870_000, calls: 412 },
        ceilings: [
          { subject_kind: 'user', window: 'month', limit_credits: 50_000_000, used_credits: 31_870_000, used_percent: 63, resets_at: '2027-01-01T00:00:00Z' },
          { subject_kind: 'installation', window: 'month', used_percent: 41, resets_at: '2027-01-01T00:00:00Z' },
        ],
      })
    }
    void chat(req, res)
  })
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve))
  const odin: FakeOdin = {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    mode: 'answer',
    keyWorks: true,
    tellsWho: false,
    mayCall: true,
    asked: [],
    left: 0,
    calls: [],
    close: () => {
      const closed = new Promise<void>((resolve) => server.close(() => resolve()))
      server.closeAllConnections()
      return closed
    },
  }
  return odin
}
