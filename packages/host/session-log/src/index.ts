import { randomUUID } from 'node:crypto'
import { mkdir, open, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Context, EventEmitter, Service } from 'cordis'
import { SessionId, type RecordBodies, type RecordKind, type SessionRecord, type SessionSummary } from '@iraven/rookery-contract'
import type {} from '@iraven/rookery-host-profile'

declare module 'cordis' {
  interface Context {
    'session-log': SessionLog
  }
}

export interface Message {
  role: 'user' | 'assistant'
  content: string
}

interface Events {
  record(session: string, record: SessionRecord): void
}

interface Session {
  summary: SessionSummary
  n: number
  /** The turn that has a question and no end yet. */
  open: { turn: string; model: string } | undefined
  /** The file ends in the middle of a line. */
  torn: boolean
  work: Promise<unknown>
}

const PART = '000001.jsonl'
const TITLE = 80

export interface SessionLog extends Pick<EventEmitter<Events>, 'on'> {}

export class SessionLog extends Service {
  static inject = ['profile']
  static {
    EventEmitter.mixin(this.prototype, 'events', ['on'])
  }
  private readonly events: EventEmitter<Events>
  private readonly sessions = new Map<string, Session>()
  private root = ''

  constructor(ctx: Context) {
    super(ctx, 'session-log')
    this.events = new EventEmitter<Events>(ctx, { label: 'session-log' })
  }

  async *[Service.init]() {
    this.root = join(this.ctx.profile.dir, 'sessions')
    await mkdir(this.root, { recursive: true, mode: 0o700 })
    for (const id of await readdir(this.root)) {
      if (!SessionId.safeParse(id).success) continue
      const { records, torn } = await this.load(id)
      if (!records.length) continue
      const session = this.fresh(id, records[0]!.at)
      session.torn = torn
      for (const record of records) this.count(session, record)
      this.sessions.set(id, session)
    }
    yield async () => {
      await Promise.all([...this.sessions.values()].map(({ work }) => work))
    }
  }

  async start(): Promise<string> {
    const id = randomUUID()
    await mkdir(join(this.root, id), { mode: 0o700 })
    this.sessions.set(id, this.fresh(id, new Date().toISOString()))
    await this.add(id, 'session.started', { format: 1 })
    return id
  }

  has(session: string): boolean {
    return this.sessions.has(session)
  }

  /** Adds one line. It is on the disk when this resolves. */
  add<K extends RecordKind>(session: string, kind: K, body: RecordBodies[K]): Promise<SessionRecord> {
    return this.after(session, async (state) => {
      const record = { n: state.n + 1, at: new Date().toISOString(), kind, body } as SessionRecord
      const file = await open(join(this.root, session, PART), 'a', 0o600)
      try {
        // Half a line is left as it is and gets an end of its own, so that no line is ever changed.
        const start = state.torn ? '\n' : ''
        state.torn = true
        await file.appendFile(`${start}${JSON.stringify(record)}\n`)
        await file.datasync()
        state.torn = false
      } finally {
        await file.close()
      }
      this.count(state, record)
      this.events.emit('record', session, record)
      return record
    })
  }

  read(session: string): Promise<SessionRecord[]> {
    return this.after(session, async () => (await this.load(session)).records)
  }

  /** The newest first. */
  list(): SessionSummary[] {
    return [...this.sessions.values()].map(({ summary }) => ({ ...summary })).sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1))
  }

  /** What a model sees of a session, worked out from its records each time. */
  async messages(session: string): Promise<Message[]> {
    const messages: Message[] = []
    const say = (role: Message['role'], content: string) => {
      const last = messages.at(-1)
      if (last?.role === role) last.content += `\n\n${content}`
      else messages.push({ role, content })
    }
    const records = await this.read(session)
    // A question that failed before a word came back is asked again by the person, so the model sees it once.
    const unheard = new Set(records.flatMap((r) => (r.kind === 'model.failed' && !r.body.text ? [r.body.turn] : [])))
    for (const record of records) {
      if (record.kind === 'person.message' && !unheard.has(record.body.turn)) say('user', record.body.text)
      if (record.kind === 'model.message' || record.kind === 'model.failed' || record.kind === 'turn.stopped') {
        if (record.body.text) say('assistant', record.body.text)
      }
    }
    return messages
  }

  /** The turns that have a question and no end. */
  openTurns(): { session: string; turn: string; model: string }[] {
    return [...this.sessions].flatMap(([session, { open }]) => (open ? [{ session, ...open }] : []))
  }

  private fresh(id: string, at: string): Session {
    return { summary: { id, title: 'New chat', startedAt: at, lastAt: at }, n: 0, open: undefined, torn: false, work: Promise.resolve() }
  }

  private count(session: Session, record: SessionRecord) {
    const first = session.summary.title === 'New chat'
    session.n = record.n
    session.summary.lastAt = record.at
    if (record.kind === 'person.message') {
      const line = record.body.text.trim().split('\n')[0]!.trim()
      if (first) session.summary.title = line.length > TITLE ? `${line.slice(0, TITLE - 1).trimEnd()}…` : line
      session.open = { turn: record.body.turn, model: record.body.model }
    } else if (record.kind !== 'session.started' && record.body.turn === session.open?.turn) session.open = undefined
  }

  /** One at a time for a session. */
  private after<T>(id: string, step: (session: Session) => Promise<T>): Promise<T> {
    const session = this.sessions.get(id)
    if (!session) return Promise.reject(new Error('There is no such session.'))
    const result = session.work.then(() => step(session))
    session.work = result.catch(() => {})
    return result
  }

  private async load(session: string): Promise<{ records: SessionRecord[]; torn: boolean }> {
    const text = await readFile(join(this.root, session, PART), 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return ''
      throw error
    })
    const records: SessionRecord[] = []
    for (const line of text.split('\n')) {
      if (!line) continue
      try {
        const record = JSON.parse(line) as SessionRecord
        if (Number.isInteger(record.n) && typeof record.kind === 'string' && record.body) records.push(record)
      } catch {
        // Half a line, from a Host that ended while it wrote.
      }
    }
    return { records, torn: text !== '' && !text.endsWith('\n') }
  }
}

export default SessionLog
