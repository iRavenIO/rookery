import { OdinError, raw, type Odin } from '@iraven/odin'
import { Context, EventEmitter, Service } from 'cordis'
import { schemas, type Brand, type OdinState } from '@iraven/rookery-contract'
import { LinkError } from '@iraven/rookery-host-link'
import type {} from '@iraven/rookery-host-place'
import type {} from '@iraven/rookery-host-profile'
import { brandAt } from './brand.ts'
import { OdinFailure, read } from './failure.ts'
import { keyWay, type Way } from './ways.ts'

export { OdinFailure, type Way }

declare module 'cordis' {
  interface Context {
    odin: OdinService
  }
}

export interface OdinConfig {
  /** The installation, for a Host that nobody sits at. */
  address?: string | undefined
  /** How often an Odin that is away is tried again, in milliseconds. */
  retry?: number | undefined
}

interface Events {
  'signed-in'(): void
  'signed-out'(reason: string | undefined): void
  unreachable(): void
}

/** What is known without asking, so that the chats open without a network. It holds no secret. */
interface Kept {
  address?: string
  way?: string
  brand?: Brand
  me?: { id: string; name: string }
}

export interface OdinService extends Pick<EventEmitter<Events>, 'on'> {}

export class OdinService extends Service {
  static inject = ['profile', 'place', 'link']
  static {
    EventEmitter.mixin(this.prototype, 'events', ['on'])
  }
  private readonly config: OdinConfig
  private readonly events: EventEmitter<Events>
  private readonly ways = new Map<string, Way>()
  private about: Kept = {}
  private client: Odin | undefined
  private kept = false
  private reachable = true
  private reason: string | undefined
  private timer: ReturnType<typeof setTimeout> | undefined
  private over = false

  constructor(ctx: Context, config: OdinConfig = {}) {
    super(ctx, 'odin')
    this.config = config
    this.events = new EventEmitter<Events>(ctx, { label: 'odin' })
  }

  async *[Service.init]() {
    yield () => {
      this.over = true
      clearTimeout(this.timer)
    }
    this.way(keyWay(this.ctx.place))
    this.about = (await this.ctx.profile.read<Kept>('odin')) ?? {}
    if (!this.about.address && this.config.address) this.about = { address: address(this.config.address), way: 'key' }
    if (this.about.address && this.about.way) {
      this.client = await this.ways.get(this.about.way)?.resume(this.about.address)
      this.kept = this.client !== undefined
    }
    if (this.client) void this.refresh()
    yield this.ctx.link.expose('odin', schemas.odin, {
      state: () => this.state(),
      connect: ({ address }) => this.spoken(() => this.connect(address)),
      signIn: ({ way, input }) => this.spoken(() => this.signIn(way, input)),
      signOut: () => this.spoken(() => this.signOut()),
    })
  }

  /** Adds a way to sign in until the plugin that brings it is unloaded. */
  way(way: Way) {
    return this.ctx.fiber.effect(() => {
      if (this.ways.has(way.id)) throw new Error(`there is a way ${way.id} already`)
      this.ways.set(way.id, way)
      return () => void this.ways.delete(way.id)
    }, `odin.way(${way.id})`)
  }

  state(): OdinState {
    const { address, brand, me } = this.about
    return {
      ...(address && { address }),
      ...(brand && { brand }),
      ...(me && { me }),
      ...(this.reason && { reason: this.reason }),
      signedIn: this.client !== undefined,
      kept: this.kept,
      reachable: this.reachable,
      ways: [...this.ways.values()].map(({ id, name }) => ({ id, name })),
    }
  }

  async connect(typed: string): Promise<OdinState> {
    const next = address(typed)
    const brand = await brandAt(next)
    // A credential belongs to one installation and is never shown to another.
    if (this.about.address !== next) await this.drop()
    this.reachable = true
    this.about = this.about.address === next ? { ...this.about, brand } : { address: next, brand }
    await this.changed(true)
    return this.state()
  }

  async signIn(id: string, input: Record<string, string>): Promise<OdinState> {
    const way = this.ways.get(id)
    if (!way || !this.about.address) throw new OdinFailure({ code: 'refused', message: 'Give the address of Odin first.' })
    let taken: { client: Odin; kept: boolean }
    try {
      taken = await way.signIn(this.about.address, input)
    } catch (error) {
      if (error instanceof TypeError) throw new OdinFailure({ code: 'refused', message: 'This is not a key. Copy the whole key, without spaces.' })
      throw error
    }
    try {
      this.about = named(this.about, await who(taken.client))
    } catch (error) {
      await way.forget()
      const failure = read(error)
      throw new OdinFailure(failure.code === 'signed_out' ? { code: 'refused', message: 'Odin does not accept this key.' } : failure)
    }
    this.client = taken.client
    this.kept = taken.kept
    this.about.way = id
    this.reason = undefined
    this.reachable = true
    await this.changed(true)
    this.events.emit('signed-in')
    return this.state()
  }

  async signOut(reason?: string): Promise<OdinState> {
    if (!this.client) return this.state()
    this.reason = reason
    await this.drop()
    await this.changed(true)
    this.events.emit('signed-out', reason)
    return this.state()
  }

  /**
   * Runs a call with the person's client. What goes wrong is thrown as an `OdinFailure`; a refused credential signs the
   * person out.
   */
  async use<T>(call: (client: Odin) => Promise<T>): Promise<T> {
    const client = this.client
    if (!client) throw new OdinFailure({ code: 'signed_out', message: this.reason ?? 'You are not signed in.' })
    try {
      const value = await call(client)
      this.reached(true)
      return value
    } catch (error) {
      throw await this.failed(error, client)
    }
  }

  private async failed(error: unknown, client: Odin): Promise<OdinFailure> {
    const failure = read(error)
    if (failure.code === 'signed_out' && this.client === client) await this.signOut(failure.message)
    else this.reached(failure.code !== 'unreachable')
    return new OdinFailure(failure)
  }

  private reached(reachable: boolean) {
    if (!reachable && !this.over) {
      clearTimeout(this.timer)
      this.timer = setTimeout(() => this.client && void this.refresh(), this.config.retry ?? 15_000)
    }
    if (this.reachable === reachable) return
    this.reachable = reachable
    void this.changed(false)
    if (!reachable) this.events.emit('unreachable')
  }

  private async refresh() {
    try {
      const me = await this.use(who)
      this.about = named(this.about, me)
      const { address: at } = this.about
      if (at) this.about = { ...this.about, brand: await brandAt(at) }
      await this.changed(true)
    } catch {
      // `use` has told the person already.
    }
  }

  private async drop() {
    this.client = undefined
    this.kept = false
    const { way, me: _, ...rest } = this.about
    this.about = rest
    if (way) await this.ways.get(way)?.forget()
  }

  private async changed(write: boolean) {
    if (this.over) return
    if (write) await this.ctx.profile.write('odin', this.about)
    this.ctx.link.publish('odin/state', this.state())
  }

  private async spoken<T>(act: () => Promise<T>): Promise<T> {
    try {
      return await act()
    } catch (error) {
      if (!(error instanceof OdinFailure)) throw error
      throw new LinkError(error.failure.code, error.failure.message)
    }
  }
}

type Me = NonNullable<Kept['me']>

/**
 * Whose credential this is. Heimdall tells it to a signed-in person and refuses a key of the person's own, so such a key
 * is proved at the models, which it is for, and stays without a name.
 */
async function who(client: Odin): Promise<Me | undefined> {
  const soon = () => ({ signal: AbortSignal.timeout(10_000) })
  try {
    const { id = '', display_name, email } = await raw.heimdall.showMe(client.http, soon())
    return { id, name: display_name || email || 'You' }
  } catch (error) {
    if (!(error instanceof OdinError) || error.status !== 403) throw error
  }
  try {
    await raw.huginn.listUsableModels(client.http, soon())
    return undefined
  } catch (error) {
    if (!(error instanceof OdinError) || error.status !== 403) throw error
    throw new OdinFailure({ code: 'refused', message: 'This key may not call models. Make one with the scope huginn.call.' })
  }
}

function named({ me: _, ...rest }: Kept, me: Me | undefined): Kept {
  return { ...rest, ...(me && { me }) }
}

/** The origin and path of an installation, from what a person typed. */
export function address(typed: string): string {
  const refuse = (message: string) => new OdinFailure({ code: 'refused', message })
  const text = typed.trim()
  let url: URL
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    throw refuse('This is not an address. It looks like odin.example.org.')
  }
  const here = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && here)) throw refuse('The address must begin with https://, so that nobody can read your key on the way.')
  if (url.username || url.password) throw refuse('Leave the name and the password out of the address.')
  return url.origin + url.pathname.replace(/\/+$/, '')
}

export default OdinService
