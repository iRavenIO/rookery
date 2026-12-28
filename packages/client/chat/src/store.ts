import type { ChatEvent, ChatRead, SessionRecord, SessionSummary } from '@iraven/rookery-contract'
import type { Watched } from '@iraven/rookery-client-link'

export interface ChatView {
  records: SessionRecord[]
  live?: { turn: string; text: string }
  error?: string
}

/** What the store asks of the Host. */
export interface Source {
  list(): Promise<SessionSummary[]>
  read(session: string): Promise<ChatRead>
}

/** Adds an event to a chat. An event that the chat holds already changes nothing. */
export function add(view: ChatView, event: ChatEvent): ChatView {
  if (event.kind === 'text') {
    const { live } = view
    if (live?.turn !== event.turn) return view
    const known = live.text.length - event.from
    if (known < 0 || known >= event.text.length) return view
    return { ...view, live: { turn: live.turn, text: live.text + event.text.slice(known) } }
  }
  const { record } = event
  if (record.n <= (view.records.at(-1)?.n ?? 0)) return view
  const records = [...view.records, record]
  if (record.kind === 'person.message') return { records, live: { turn: record.body.turn, text: '' } }
  return { records }
}

/** The chats as this Client knows them: read once, then kept in step by events. */
export class ChatStore {
  private readonly source: Source
  private summaries: SessionSummary[] | undefined
  private readonly views = new Map<string, ChatView>()
  /** Events that came while a chat was being read. */
  private readonly early = new Map<string, ChatEvent[]>()
  private readonly listeners = new Set<() => void>()
  private listing = false
  private stale = false

  constructor(source: Source) {
    this.source = source
  }

  private readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  readonly list: Watched<SessionSummary[]> = { get: () => this.summaries, subscribe: this.subscribe }
  view(session: string): Watched<ChatView> {
    return { get: () => this.views.get(session), subscribe: this.subscribe }
  }

  readonly take = (event: ChatEvent) => {
    const { session } = event
    const early = this.early.get(session)
    if (early) early.push(event)
    const view = this.views.get(session)
    if (view) this.set(session, add(view, event))
    if (event.kind === 'record') void this.refresh()
  }

  /** Events were lost: everything that is shown is read again. */
  readonly reset = () => {
    void this.refresh()
    for (const session of this.views.keys()) void this.open(session)
  }

  async open(session: string): Promise<void> {
    const early: ChatEvent[] = []
    this.early.set(session, early)
    try {
      const { records, live, n: _ } = await this.source.read(session)
      if (this.early.get(session) !== early) return
      this.set(session, early.reduce(add, { records, ...(live && { live }) }))
    } catch (error) {
      if (this.early.get(session) !== early) return
      if ((error as { code?: string }).code === 'broken') return this.open(session)
      this.set(session, { records: this.views.get(session)?.records ?? [], error: (error as Error).message })
    } finally {
      if (this.early.get(session) === early) this.early.delete(session)
    }
  }

  async refresh(): Promise<void> {
    this.stale = true
    if (this.listing) return
    this.listing = true
    try {
      while (this.stale) {
        this.stale = false
        try {
          this.summaries = await this.source.list()
          this.tell()
        } catch (error) {
          if ((error as { code?: string }).code !== 'broken') return
          this.stale = true
        }
      }
    } finally {
      this.listing = false
    }
  }

  private set(session: string, view: ChatView) {
    this.views.set(session, view)
    this.tell()
  }

  private tell() {
    this.listeners.forEach((listener) => listener())
  }
}
