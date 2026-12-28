import { useSyncExternalStore } from 'react'
import type { ClientLink, LinkStatus, Watched } from './service.ts'

export const useWatched = <T>(watched: Watched<T>): T | undefined => useSyncExternalStore(watched.subscribe, watched.get)
export const useStatus = (link: ClientLink): LinkStatus => useWatched(link.state)!
