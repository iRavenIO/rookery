import { Banner, Button, IconButton } from '@iraven/odin-ui'
import type { Context } from 'cordis'
import { ArrowUp } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import type {} from '@iraven/rookery-client-layout'
import { useWatched } from '@iraven/rookery-client-link'

export const name = 'home'
export const inject = ['link', 'layout']

const today = () => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()).replace(',', '')

export function apply(ctx: Context) {
  const { link, layout } = ctx
  const state = link.watch('odin', 'state', 'odin/state')

  function Ask() {
    const [text, setText] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string>()
    const ask = (event: FormEvent) => {
      event.preventDefault()
      if (busy || !text.trim()) return
      setBusy(true)
      setError(undefined)
      link
        .call('chat', 'send', { model: 'chat', text })
        .then(({ session }) => layout.go('chat', session))
        .catch((reason: Error) => setError(reason.message))
        .finally(() => setBusy(false))
    }
    return (
      <form onSubmit={ask} className="flex flex-col gap-2">
        {error && <Banner tone="danger">{error}</Banner>}
        <div className="flex items-center gap-2 rounded-full border border-line-control bg-field py-1 ps-5 pe-1 focus-within:border-focus focus-within:outline-1 focus-within:outline-focus">
          <input
            aria-label="Ask Rookery"
            placeholder="Ask Rookery"
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="min-h-control min-w-0 grow bg-transparent text-field outline-none placeholder:text-text-3"
          />
          <IconButton variant="primary" type="submit" label="Ask" loading={busy} disabled={!text.trim()} icon={<ArrowUp aria-hidden className="size-4" />} />
        </div>
      </form>
    )
  }

  function Home() {
    const tiles = useWatched(useMemo(() => layout.in('home.tiles'), []))!
    const odin = useWatched(state)
    return (
      <div className="flex min-h-full flex-col">
        <div className="mx-auto flex w-full max-w-(--width-column) grow flex-col gap-7 px-4 py-7">
          <div className="flex flex-col items-center gap-1 text-center">
            <p className="text-text-3">{today()}</p>
            <h1 className="font-display text-number font-bold wrap-anywhere">{odin?.me ? `Hello, ${odin.me.name}` : 'Hello'}</h1>
          </div>
          <nav aria-label="Apps" className="flex flex-wrap justify-center gap-6">
            {tiles.map(({ id, label, icon, tint, page }) => (
              <button
                key={id}
                type="button"
                onClick={() => layout.go(page)}
                className="flex min-w-(--size-tile) cursor-pointer flex-col items-center gap-2 rounded-card p-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <span className="flex size-(--size-tile) items-center justify-center rounded-card text-ink" style={{ background: `var(--tile-${tint})` }}>
                  {icon}
                </span>
                {label}
              </button>
            ))}
          </nav>
        </div>
        <div className="sticky bottom-0 bg-background px-4 pt-2 pb-5">
          <div className="mx-auto w-full max-w-(--width-column)">
            {odin?.signedIn !== false ? <Ask /> : <Button onClick={() => layout.go('welcome')}>Sign in to ask</Button>}
          </div>
        </div>
      </div>
    )
  }

  layout.put('page', { id: 'home', order: 0, title: 'Home', view: Home })
}
