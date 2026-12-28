import { Banner, Button, IconButton, Select, State, Textarea } from '@iraven/odin-ui'
import type { Context } from 'cordis'
import { ArrowLeft, ArrowUp, Loader2, MessageCircle, Plus, Square } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type {} from '@iraven/rookery-client-layout'
import { useWatched } from '@iraven/rookery-client-link'
import { ROLES, type SessionRecord } from '@iraven/rookery-contract'
import { ChatStore, type ChatView } from './store.ts'

export const name = 'chat'
export const inject = ['link', 'layout']

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })
const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const when = (at: string) => {
  const date = new Date(at)
  return date.toDateString() === new Date().toDateString() ? TIME.format(date) : DAY.format(date)
}
const said = 'whitespace-pre-wrap wrap-anywhere text-lead'

export function apply(ctx: Context) {
  const { link, layout } = ctx
  const store = new ChatStore({ list: () => link.call('chat', 'list', {}), read: (session) => link.call('chat', 'read', { session }) })
  link.follow('chat', store.take, store.reset)
  void store.refresh()

  function List({ chosen }: { chosen: string | undefined }) {
    const chats = useWatched(store.list)
    return (
      <nav aria-label="Chats" className="flex flex-col gap-1">
        <Button icon={<Plus aria-hidden className="size-4" />} onClick={() => layout.go('chat', 'new')} className="mb-2 self-start">
          New chat
        </Button>
        {chats?.length === 0 && <p className="p-2 text-text-muted">No chats yet.</p>}
        {chats?.map(({ id, title, lastAt }) => (
          <button
            key={id}
            type="button"
            aria-current={id === chosen ? 'page' : undefined}
            onClick={() => layout.go('chat', id)}
            className="flex min-h-control cursor-pointer flex-col items-start rounded-row px-3 py-2 text-start hover:bg-quiet-hover focus-visible:outline-2 focus-visible:outline-focus aria-[current=page]:bg-chosen"
          >
            <span className="line-clamp-2 font-semibold wrap-anywhere">{title}</span>
            <span className="text-small text-text-3">{when(lastAt)}</span>
          </button>
        ))}
      </nav>
    )
  }

  function useModels() {
    const [models, setModels] = useState<string[]>()
    const [error, setError] = useState<string>()
    useEffect(() => {
      let here = true
      link.call('chat', 'models', {}).then(
        (names) => here && setModels(names),
        (reason: Error) => here && setError(reason.message),
      )
      return () => void (here = false)
    }, [])
    return { models, error }
  }

  function Talk({ session }: { session: string | undefined }) {
    const view = useWatched(useMemo(() => store.view(session ?? ''), [session]))
    useEffect(() => {
      if (session) void store.open(session)
    }, [session])
    const { models, error: noModels } = useModels()
    const [picked, setPicked] = useState<string>()
    const [text, setText] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string>()
    const last = view?.records.findLast((record) => record.kind === 'person.message')
    const usual = last?.body.model ?? models?.find((one) => one === ROLES[0]) ?? models?.[0]
    const model = picked ?? usual ?? ROLES[0]
    const running = view?.live !== undefined

    const send = useCallback(
      async (words: string) => {
        setBusy(true)
        setError(undefined)
        try {
          const sent = await link.call('chat', 'send', { ...(session && { session }), model, text: words })
          if (!session) layout.go('chat', sent.session)
          return true
        } catch (reason) {
          setError((reason as Error).message)
          return false
        } finally {
          setBusy(false)
        }
      },
      [session, model],
    )
    const submit = async () => {
      if (busy || running || !text.trim()) return
      if (await send(text)) setText('')
    }
    const stop = () => {
      if (session) link.call('chat', 'stop', { session }).catch((reason: Error) => setError(reason.message))
    }

    return (
      <section aria-label="Conversation" className="flex min-h-0 min-w-0 grow flex-col gap-3">
        <Conversation view={view} fresh={!session} again={busy || running ? undefined : (words) => void send(words)} signIn={() => layout.go('welcome')} />
        {(error ?? view?.error) && <Banner tone="danger">{error ?? view?.error}</Banner>}
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
          className="flex shrink-0 flex-col gap-2 rounded-card border border-line-control bg-field p-2 focus-within:border-focus focus-within:outline-1 focus-within:outline-focus"
        >
          <Textarea
            aria-label="Message"
            placeholder={session ? 'Reply' : 'Ask something'}
            rows={2}
            value={text}
            autoFocus
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
              event.preventDefault()
              void submit()
            }}
            className="resize-none border-transparent! outline-none!"
          />
          <div className="flex items-center justify-between gap-2">
            <Select
              aria-label="Model"
              chip={{ on: false }}
              options={(models?.includes(model) ? models : [model, ...(models ?? [])]).map((one) => ({ value: one, label: one }))}
              value={model}
              onValueChange={setPicked}
              loading={!models && !noModels}
            />
            {running ? (
              <Button onClick={stop} icon={<Square aria-hidden className="size-4 fill-current" />}>
                Stop
              </Button>
            ) : (
              <IconButton variant="primary" type="submit" label="Send" loading={busy} disabled={!text.trim()} icon={<ArrowUp aria-hidden className="size-4" />} />
            )}
          </div>
        </form>
      </section>
    )
  }

  function Chat({ param }: { param: string | undefined }) {
    const session = param === 'new' ? undefined : param
    return (
      <div className="mx-auto flex h-full w-full max-w-(--width-page) gap-5 px-4 py-4 md:px-5">
        <aside className={`min-h-0 w-full shrink-0 overflow-y-auto rounded-card border border-border bg-card p-3 md:block md:w-(--width-sidebar) ${param ? 'hidden' : ''}`}>
          <List chosen={session} />
        </aside>
        <div className={`min-h-0 min-w-0 grow flex-col gap-2 md:flex ${param ? 'flex' : 'hidden'}`}>
          <Button variant="quiet" className="self-start md:hidden" icon={<ArrowLeft aria-hidden className="size-4" />} onClick={() => layout.go('chat')}>
            All chats
          </Button>
          <Talk key={session ?? 'new'} session={session} />
        </div>
      </div>
    )
  }

  layout.put('page', { id: 'chat', order: 10, title: 'Chats', view: Chat })
  layout.put('home.tiles', { id: 'chat', order: 10, label: 'Chats', icon: <MessageCircle aria-hidden className="size-6" />, tint: 'sea', page: 'chat' })
}

interface ConversationProps {
  view: ChatView | undefined
  fresh: boolean
  /** Sends a question once more. Absent while an answer is written. */
  again: ((text: string) => void) | undefined
  signIn: () => void
}

export function Conversation({ view, fresh, again, signIn }: ConversationProps) {
  const box = useRef<HTMLDivElement>(null)
  const atEnd = useRef(true)
  useLayoutEffect(() => {
    if (atEnd.current && box.current) box.current.scrollTop = box.current.scrollHeight
  }, [view])
  const records = view?.records ?? []
  const question = (turn: string) => {
    const record = records.find((one) => one.kind === 'person.message' && one.body.turn === turn)
    return record?.kind === 'person.message' ? record.body.text : undefined
  }
  return (
    <div
      ref={box}
      role="log"
      aria-label="Messages"
      tabIndex={0}
      onScroll={({ currentTarget: at }) => (atEnd.current = at.scrollHeight - at.scrollTop - at.clientHeight < 48)}
      className="flex min-h-0 grow flex-col gap-5 overflow-y-auto rounded-row py-2 focus-visible:outline-2 focus-visible:outline-focus"
    >
      {fresh && <p className="m-auto text-lead text-text-muted">What do you want to know?</p>}
      {records.map((record) => (
        <Line
          key={record.n}
          record={record}
          again={again && record === records.at(-1) && 'turn' in record.body ? () => again(question((record.body as { turn: string }).turn) ?? '') : undefined}
          signIn={signIn}
        />
      ))}
      {view?.live && (
        <div className="flex flex-col items-start gap-2" aria-busy data-live>
          {view.live.text && <p className={said}>{view.live.text}</p>}
          <State tone="off" icon={<Loader2 aria-hidden className="size-3 shrink-0 animate-spin" />}>
            Writing
          </State>
        </div>
      )}
    </div>
  )
}

function Line({ record, again, signIn }: { record: SessionRecord; again: (() => void) | undefined; signIn: () => void }) {
  switch (record.kind) {
    case 'session.started':
      return null
    case 'person.message':
      return <p className={`ms-auto max-w-10/12 rounded-card border border-border bg-card px-4 py-3 ${said}`}>{record.body.text}</p>
    case 'model.message':
      return (
        <div className="flex flex-col gap-1">
          <p className={said}>{record.body.text}</p>
          <p className="text-small text-text-3">
            {record.body.model}
            {record.body.usage && `, ${record.body.usage.input + record.body.usage.output} tokens`}
          </p>
        </div>
      )
    case 'turn.stopped':
      return (
        <div className="flex flex-col items-start gap-2">
          {record.body.text && <p className={said}>{record.body.text}</p>}
          <State tone="off">{record.body.by === 'person' ? 'Stopped' : 'Stopped, because Rookery closed'}</State>
        </div>
      )
    case 'model.failed': {
      const { text, failure } = record.body
      const act =
        failure.code === 'signed_out' ? <Button onClick={signIn}>Sign in</Button> : failure.code !== 'ceiling' && again && <Button onClick={again}>Send again</Button>
      return (
        <div className="flex flex-col gap-2">
          {text && <p className={said}>{text}</p>}
          <Banner tone="warning" actions={act}>
            {failure.message}
          </Banner>
        </div>
      )
    }
  }
}
