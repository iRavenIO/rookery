import type { ClientLink } from './service.ts'

declare module 'cordis' {
  interface Context {
    link: ClientLink
  }
}

export * from './service.ts'
export { useStatus, useWatched } from './hooks.ts'
