import type { ComponentType, ReactNode } from 'react'
import { Context, Service } from 'cordis'
import type { Watched } from '@iraven/rookery-client-link'

/** The named places where a plugin puts something. */
export interface Places {
  'top.right': { id: string; order: number; view: ComponentType }
  'home.tiles': { id: string; order: number; label: string; icon: ReactNode; tint: 'sea' | 'slate'; page: string }
  page: { id: string; order: number; title: string; view: ComponentType<{ param: string | undefined }> }
}

export interface Address {
  page: string
  param?: string
}

const HOME: Address = { page: 'home' }

/** `#/chat/<id>` is the page `chat` with a parameter. */
export function readAddress(hash: string): Address {
  const [, page, param] = /^#\/([a-z-]+)(?:\/([\w-]+))?$/.exec(hash) ?? []
  return page ? { page, ...(param && { param }) } : HOME
}

export class LayoutBase extends Service {
  private readonly things = new Map<string, Map<string, { order: number }>>()
  private readonly lists = new Map<string, readonly unknown[]>()
  private readonly listeners = new Set<() => void>()
  private address: Address = HOME

  constructor(ctx: Context) {
    super(ctx, 'layout')
  }

  *[Service.init]() {
    const read = () => {
      this.address = readAddress(location.hash)
      this.tell()
    }
    read()
    window.addEventListener('hashchange', read)
    yield () => window.removeEventListener('hashchange', read)
  }

  /** Puts something in a place until the plugin is unloaded. */
  put<P extends keyof Places>(place: P, thing: Places[P]): () => void {
    return this.ctx.fiber.effect(() => {
      const things = this.things.get(place) ?? new Map<string, { order: number }>()
      if (things.has(thing.id)) throw new Error(`${place} has a ${thing.id} already`)
      this.things.set(place, things.set(thing.id, thing))
      this.sort(place)
      return () => {
        things.delete(thing.id)
        this.sort(place)
      }
    }, `layout.put(${place}, ${thing.id})`)
  }

  in<P extends keyof Places>(place: P): Watched<readonly Places[P][]> {
    const none: readonly Places[P][] = []
    return { get: () => (this.lists.get(place) as readonly Places[P][] | undefined) ?? none, subscribe: this.listen }
  }

  readonly at: Watched<Address> = { get: () => this.address, subscribe: (listener) => this.listen(listener) }

  go(page: string, param?: string) {
    const hash = param ? `#/${page}/${param}` : `#/${page}`
    this.address = readAddress(hash)
    this.tell()
    location.hash = hash
  }

  private readonly listen = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  private sort(place: string) {
    this.lists.set(place, [...(this.things.get(place)?.values() ?? [])].sort((a, b) => a.order - b.order))
    this.tell()
  }

  private tell() {
    this.listeners.forEach((listener) => listener())
  }
}
