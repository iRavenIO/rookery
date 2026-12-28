import { Banner, Button } from '@iraven/odin-ui'
import { Service, type Context } from 'cordis'
import { useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { useStatus, useWatched } from '@iraven/rookery-client-link'
import { LayoutBase } from './service.ts'

export { readAddress, type Address, type Places } from './service.ts'

declare module 'cordis' {
  interface Context {
    layout: Layout
  }
}

export interface LayoutConfig {
  root: Element
}

export class Layout extends LayoutBase {
  static inject = ['link']
  private readonly root: Element

  constructor(ctx: Context, { root }: LayoutConfig) {
    super(ctx)
    this.root = root
  }

  override *[Service.init]() {
    yield* super[Service.init]()
    const root = createRoot(this.root)
    root.render(<Frame ctx={this.ctx} layout={this} />)
    yield () => root.unmount()
  }
}

function Frame({ ctx, layout }: { ctx: Context; layout: Layout }) {
  const [tops, pages, odinState] = useMemo(
    () => [layout.in('top.right'), layout.in('page'), ctx.link.watch('odin', 'state', 'odin/state')] as const,
    [ctx, layout],
  )
  const top = useWatched(tops)!
  const { page: id, param } = useWatched(layout.at)!
  const page = useWatched(pages)!.find((one) => one.id === id)
  const odin = useWatched(odinState)
  return (
    <div className="flex h-full flex-col bg-background text-text">
      <header className="flex min-h-(--width-rail) shrink-0 flex-wrap items-center gap-x-4 gap-y-2 bg-frame px-4 py-2 md:px-5">
        <button
          type="button"
          onClick={() => layout.go('home')}
          title="Home"
          className="cursor-pointer rounded-badge font-display text-dialog font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Rookery
        </button>
        {odin?.brand && (
          <span className="flex min-w-0 items-center gap-2 text-text-muted">
            {odin.brand.logo && <img src={odin.brand.logo} alt="" className="size-4 object-contain" />}
            <span className="wrap-anywhere">{odin.brand.name}</span>
          </span>
        )}
        <div className="ms-auto flex min-h-control flex-wrap items-center gap-2">
          {top.map(({ id, view: View }) => (
            <View key={id} />
          ))}
        </div>
      </header>
      <Notices ctx={ctx} away={odin?.signedIn === true && !odin.reachable} />
      <main className="min-h-0 grow overflow-y-auto" aria-label={page?.title}>
        {page && <page.view key={page.id} param={param} />}
        {!page && <Missing home={() => layout.go('home')} />}
      </main>
    </div>
  )
}

function Notices({ ctx, away }: { ctx: Context; away: boolean }) {
  const status = useStatus(ctx.link)
  const note = (tone: 'warning' | 'danger', title: string, text: string) => (
    <div className="shrink-0 px-4 pt-3 md:px-5">
      <Banner tone={tone} title={title}>
        {text}
      </Banner>
    </div>
  )
  if (status.is === 'refused') {
    return status.code === 'secret'
      ? note('danger', 'This window is not connected', 'Close it and open Rookery again.')
      : note('danger', 'This window is not connected', status.message)
  }
  if (status.is === 'broken') return note('warning', 'Connecting again', 'Rookery is starting again. Your chats are safe.')
  if (away) return note('warning', 'Odin cannot be reached', 'You can read your chats. New messages wait for the network.')
  return null
}

function Missing({ home }: { home: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 p-7">
      <p className="text-lead text-text-muted">This page is not here.</p>
      <Button onClick={home}>Go to Home</Button>
    </div>
  )
}

export default Layout
