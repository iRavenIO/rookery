import { cleanup } from '@testing-library/react'
import { Context } from 'cordis'
import { onTestFinished, vi } from 'vitest'
import type { LinkStatus, Watched } from '@iraven/rookery-client-link'
import type { OdinState } from '@iraven/rookery-contract'

export const signedIn: OdinState = {
  address: 'https://odin.example.org',
  brand: { name: 'iRaven', color: '#ff8a5c' },
  me: { id: 'usr_ada', name: 'Ada Lovelace' },
  signedIn: true,
  kept: true,
  reachable: true,
  ways: [{ id: 'key', name: 'Key' }],
}
export const signedOut: OdinState = { signedIn: false, kept: false, reachable: true, ways: [] }

export function kept<T>(value: T | undefined): Watched<T> & { set(next: T): void } {
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    set: (next) => {
      value = next
      listeners.forEach((listener) => listener())
    },
  }
}

/** A Client without a Host: a test answers the calls and changes what the Host keeps. */
export function clientStub(first: OdinState | undefined = signedIn) {
  const odin = kept<OdinState>(first)
  const status = kept<LinkStatus>({ is: 'ready' })
  const call = vi.fn(async (_service: string, _method: string, _args: unknown): Promise<any> => undefined)
  let handler: ((body: any) => void) | undefined
  const ctx = new Context()
  ctx.provide('link', { state: status, watch: () => odin, call, follow: (_: string, event: (body: any) => void) => ((handler = event), () => {}) } as never)
  location.hash = ''
  document.body.innerHTML = '<div id="root"></div>'
  onTestFinished(async () => {
    cleanup()
    await ctx.fiber.dispose()
  })
  return { ctx, odin, status, call, event: (body: unknown) => handler?.(body), root: document.getElementById('root')! }
}
