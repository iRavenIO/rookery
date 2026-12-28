import { Banner, Button, Progress } from '@iraven/odin-ui'
import type { Context } from 'cordis'
import { Settings as Cog, UserRound } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type {} from '@iraven/rookery-client-layout'
import { useWatched } from '@iraven/rookery-client-link'
import type { Ceiling, Spent, Usage } from '@iraven/rookery-contract'

export const name = 'settings'
export const inject = ['link', 'layout']

const DOLLARS = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
/** A million credits are one dollar. */
export function money(credits: number): string {
  return credits > 0 && credits < 10_000 ? 'less than $0.01' : DOLLARS.format(credits / 1_000_000)
}
const WHOSE: Record<string, string> = { user: 'Your', group: "Your group's", installation: "The organization's", key: "This key's" }
const WINDOWS: Record<string, string> = { day: 'daily', week: 'weekly', month: 'monthly' }
const ceiling = ({ of, window }: Ceiling) => `${WHOSE[of] ?? 'Another'} ${WINDOWS[window] ?? window} limit`

export function apply(ctx: Context) {
  const { link, layout } = ctx
  const state = link.watch('odin', 'state', 'odin/state')

  function Cost() {
    const [usage, setUsage] = useState<Usage>()
    const [error, setError] = useState<string>()
    useEffect(() => {
      let here = true
      link.call('odin.models', 'usage', {}).then(
        (value) => here && setUsage(value),
        (reason: Error) => here && setError(reason.message),
      )
      return () => void (here = false)
    }, [])
    if (error) return <Banner tone="warning">{error}</Banner>
    if (!usage) return <p className="text-text-muted">Loading</p>
    return (
      <>
        <dl className="grid grid-cols-2 gap-4">
          <Sum label="Today" spent={usage.today} />
          <Sum label="This month" spent={usage.month} />
        </dl>
        {usage.ceilings.map((one) => (
          <Progress key={`${one.of} ${one.window}`} label={ceiling(one)} value={one.usedPercent} labels={{ value: () => `${one.usedPercent}% used` }} />
        ))}
      </>
    )
  }

  function SettingsPage() {
    const odin = useWatched(state)
    const [error, setError] = useState<string>()
    if (!odin) return null
    const signOut = () => void link.call('odin', 'signOut', {}).catch((reason: Error) => setError(reason.message))
    return (
      <div className="mx-auto flex w-full max-w-(--width-column) flex-col gap-5 px-4 py-6">
        <h1 className="font-display text-page font-bold">Settings</h1>
        <Part title="Account">
          {odin.signedIn ? (
            <>
              <dl className="flex flex-col gap-3">
                {odin.me && <Fact label="Name">{odin.me.name}</Fact>}
                <Fact label="Organization">{odin.brand?.name}</Fact>
                <Fact label="Odin">{odin.address}</Fact>
                <Fact label="Key">{odin.kept ? 'Kept in the keychain of this computer' : 'Kept until Rookery closes. No keychain was found here.'}</Fact>
              </dl>
              {error && <Banner tone="danger">{error}</Banner>}
              <Button onClick={signOut} className="self-start">
                Sign out
              </Button>
            </>
          ) : (
            <>
              <p className="text-text-muted">You are not signed in.</p>
              <Button onClick={() => layout.go('welcome')} className="self-start">
                Sign in
              </Button>
            </>
          )}
        </Part>
        {odin.signedIn && (
          <Part title="What the models cost you">
            <Cost />
          </Part>
        )}
      </div>
    )
  }

  function Me() {
    const odin = useWatched(state)
    if (!odin?.signedIn) return null
    return (
      <Button variant="quiet" icon={<UserRound aria-hidden className="size-4" />} onClick={() => layout.go('settings')}>
        {odin.me?.name ?? 'Account'}
      </Button>
    )
  }

  layout.put('page', { id: 'settings', order: 90, title: 'Settings', view: SettingsPage })
  layout.put('home.tiles', { id: 'settings', order: 90, label: 'Settings', icon: <Cog aria-hidden className="size-6" />, tint: 'slate', page: 'settings' })
  layout.put('top.right', { id: 'me', order: 90, view: Me })
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title} className="flex flex-col gap-4 rounded-card border border-border bg-card p-4">
    <h2 className="text-lead font-semibold">{title}</h2>
    {children}
  </section>
)

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt className="text-small text-text-3">{label}</dt>
    <dd className="wrap-anywhere">{children}</dd>
  </div>
)

const Sum = ({ label, spent }: { label: string; spent: Spent }) => (
  <div>
    <dt className="text-small text-text-3">{label}</dt>
    <dd className="font-display text-dialog font-bold">{money(spent.credits)}</dd>
    <dd className="text-small text-text-muted">{spent.calls === 1 ? '1 call' : `${spent.calls} calls`}</dd>
  </div>
)
