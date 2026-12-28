import { Banner, Button, Field, Input, SecretInput } from '@iraven/odin-ui'
import type { Context } from 'cordis'
import { useState, type FormEvent, type ReactNode } from 'react'
import type {} from '@iraven/rookery-client-layout'
import { useWatched } from '@iraven/rookery-client-link'
import type { OdinState } from '@iraven/rookery-contract'

export const name = 'welcome'
export const inject = ['link', 'layout']

export function apply(ctx: Context) {
  const { link, layout } = ctx
  const state = link.watch('odin', 'state', 'odin/state')

  let was: boolean | undefined
  const guide = () => {
    const now = state.get()?.signedIn
    if (now === undefined || now === was) return
    was = now
    if (!now) layout.go('welcome')
    else if (layout.at.get()?.page === 'welcome') layout.go('home')
  }
  ctx.fiber.effect(() => state.subscribe(guide), 'welcome.guide')
  guide()

  /** Runs a step of the form, and keeps what went wrong to show it at its field. */
  function useStep(act: () => Promise<unknown>) {
    const [error, setError] = useState<string>()
    const [busy, setBusy] = useState(false)
    const submit = (event: FormEvent) => {
      event.preventDefault()
      if (busy) return
      setBusy(true)
      setError(undefined)
      act()
        .catch((reason: Error) => setError(reason.message))
        .finally(() => setBusy(false))
    }
    return { error, busy, submit }
  }

  function Address({ known, done }: { known: string | undefined; done: () => void }) {
    const [address, setAddress] = useState(known ?? '')
    const { error, busy, submit } = useStep(() => link.call('odin', 'connect', { address }).then(done))
    return (
      <Step submit={submit}>
        <Field label="Address of your organization's Odin" wide error={error}>
          <Input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="odin.example.org" autoFocus required inputMode="url" autoCapitalize="none" spellCheck={false} />
        </Field>
        <Button variant="primary" type="submit" loading={busy}>
          Continue
        </Button>
      </Step>
    )
  }

  function Key({ odin, back }: { odin: OdinState; back: () => void }) {
    const [key, setKey] = useState('')
    const { error, busy, submit } = useStep(() => link.call('odin', 'signIn', { way: 'key', input: { key } }))
    return (
      <Step submit={submit}>
        <div>
          <p className="text-lead font-semibold">{odin.brand?.name ?? 'Odin'}</p>
          <p className="text-small text-text-muted wrap-anywhere">{odin.address}</p>
        </div>
        <Field label="Your key" wide error={error} help="Make a key in the portal of Odin, with the scopes huginn.call and muninn.user. You give it once.">
          <SecretInput onValueChange={setKey} />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" type="submit" loading={busy} disabled={!key.trim()}>
            Sign in
          </Button>
          <Button variant="quiet" onClick={back}>
            Another address
          </Button>
        </div>
      </Step>
    )
  }

  function Welcome() {
    const odin = useWatched(state)
    const [other, setOther] = useState(false)
    if (!odin) return null
    return (
      <div className="mx-auto flex w-full max-w-(--width-main) flex-col gap-5 px-4 py-6 md:py-8">
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-page font-bold">Welcome to Rookery</h1>
          <p className="text-lead text-text-muted">Talk to the models of your organization. Your chats are kept on this computer.</p>
        </div>
        {odin.reason && (
          <Banner tone="warning" title="You were signed out">
            {odin.reason}
          </Banner>
        )}
        {odin.signedIn && <Button onClick={() => layout.go('home')}>Go to Home</Button>}
        {!odin.signedIn && (odin.address && !other ? <Key odin={odin} back={() => setOther(true)} /> : <Address known={odin.address} done={() => setOther(false)} />)}
      </div>
    )
  }

  layout.put('page', { id: 'welcome', order: 0, title: 'Welcome', view: Welcome })
}

const Step = ({ submit, children }: { submit: (event: FormEvent) => void; children: ReactNode }) => (
  <form onSubmit={submit} className="flex flex-col items-start gap-4 rounded-card border border-border bg-card p-4 *:data-[ui=field]:w-full">
    {children}
  </form>
)
