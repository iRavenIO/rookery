import { Odin } from '@iraven/odin'
import type { Place } from '@iraven/rookery-host-place'

/**
 * A way to sign in. It gives a client of Odin that carries the person's credential and keeps it valid. Nothing else in
 * Rookery knows which kind of credential that is.
 */
export interface Way {
  id: string
  name: string
  signIn(address: string, input: Record<string, string>): Promise<{ client: Odin; kept: boolean }>
  /** The client from an earlier sign-in, when its credential was kept. */
  resume(address: string): Promise<Odin | undefined>
  forget(): Promise<void>
}

const NAME = 'odin.key'

/** With a key that the person made in the portal. */
export function keyWay(place: Place): Way {
  return {
    id: 'key',
    name: 'Key',
    async signIn(address, input) {
      const key = (input['key'] ?? '').trim()
      const client = new Odin({ baseUrl: address, key })
      return { client, kept: await place.keep(NAME, key) }
    },
    async resume(address) {
      const key = await place.secret(NAME)
      return key ? new Odin({ baseUrl: address, key }) : undefined
    },
    forget: () => place.forget(NAME),
  }
}
