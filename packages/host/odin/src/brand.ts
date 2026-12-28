import { Odin, OdinError, raw } from '@iraven/odin'
import { z } from 'zod'
import type { Brand } from '@iraven/rookery-contract'
import { OdinFailure, read } from './failure.ts'

const Answer = z.object({ name: z.string().min(1).max(200), logo_url: z.string().optional(), color: z.string().optional() })
const LARGEST = 256 * 1024

/** The look of an installation. It is public, so this client has no key: with a clientId it reads none from the environment. */
export async function brandAt(address: string): Promise<Brand> {
  let answer: unknown
  try {
    const client = new Odin({ baseUrl: address, clientId: 'rookery' })
    answer = await raw.odin.getBrand(client.http, { signal: AbortSignal.timeout(10_000) })
  } catch (error) {
    const timedOut = error instanceof DOMException
    if (error instanceof OdinError && (error.status === 404 || !error.code)) throw nobody()
    throw new OdinFailure(timedOut ? { code: 'unreachable', message: 'Odin did not answer in time.' } : read(error))
  }
  const brand = Answer.safeParse(answer)
  if (!brand.success) throw nobody()
  const { name, color = '', logo_url } = brand.data
  const logo = logo_url ? await picture(logo_url, address) : undefined
  return { name, color: /^#[0-9a-f]{6}$/i.test(color) ? color : '', ...(logo && { logo }) }
}

const nobody = () => new OdinFailure({ code: 'refused', message: 'There is no Odin at this address.' })

async function picture(path: string, address: string): Promise<string | undefined> {
  try {
    const url = new URL(path, `${address}/`)
    if (url.origin !== new URL(address).origin && url.protocol !== 'https:') return undefined
    const answer = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: 'error' })
    const type = answer.headers.get('content-type')?.split(';')[0]?.trim() ?? ''
    if (!answer.ok || !/^image\/[a-z0-9.+-]+$/.test(type) || Number(answer.headers.get('content-length')) > LARGEST) return undefined
    const bytes = Buffer.from(await answer.arrayBuffer())
    return bytes.length > LARGEST ? undefined : `data:${type};base64,${bytes.toString('base64')}`
  } catch {
    return undefined
  }
}
