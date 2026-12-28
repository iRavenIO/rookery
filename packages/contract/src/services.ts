import { z } from 'zod'
import type { Failure, SessionRecord, SessionSummary } from './session.ts'

/** The names an installation gives to models by their role. The app knows no other name. */
export const ROLES = ['chat', 'chat.fast', 'chat.strong', 'chat.strongest', 'small'] as const

const none = z.strictObject({})
export const SessionId = z.string().regex(/^[0-9a-f-]{36}$/)
const model = z.string().min(1).max(200)

/** The schema of the arguments of every method a Client may call. */
export const schemas = {
  odin: {
    state: none,
    connect: z.strictObject({ address: z.string().min(1).max(2000) }),
    signIn: z.strictObject({ way: z.string().max(64), input: z.record(z.string().max(64), z.string().max(4000)) }),
    signOut: none,
  },
  'odin.models': {
    usage: none,
  },
  chat: {
    models: none,
    list: none,
    read: z.strictObject({ session: SessionId }),
    send: z.strictObject({
      session: SessionId.optional(),
      agent: z.string().min(1).max(64).optional(),
      model,
      text: z.string().trim().min(1).max(200_000),
    }),
    stop: z.strictObject({ session: SessionId }),
  },
} as const

export interface Brand {
  name: string
  color: string
  /** The picture itself as a data address, so that the page loads nothing from outside. */
  logo?: string
}

export interface OdinState {
  address?: string
  brand?: Brand
  /** Absent while Odin does not say whose credential it is, as with a key. */
  me?: { id: string; name: string }
  signedIn: boolean
  /** False when the credential is lost as soon as this Host ends. */
  kept: boolean
  reachable: boolean
  /** Why the person was signed out, when it was not their own doing. */
  reason?: string
  ways: { id: string; name: string }[]
}

export interface Spent {
  /** A million credits are one dollar. */
  credits: number
  calls: number
}
export interface Ceiling {
  of: string
  window: string
  usedPercent: number
  resetsAt: string
}
export interface Usage {
  today: Spent
  month: Spent
  ceilings: Ceiling[]
}

export interface ChatRead {
  records: SessionRecord[]
  /** The answer that is being written now. */
  live?: { turn: string; text: string }
  /** The number of the last event that this answer already holds. */
  n: number
}

export type ChatEvent =
  | { kind: 'record'; session: string; record: SessionRecord }
  /** `from` is the length of the answer before this piece. */
  | { kind: 'text'; session: string; turn: string; from: number; text: string }

export type Args<S extends keyof typeof schemas, M extends keyof (typeof schemas)[S]> = z.input<
  Extract<(typeof schemas)[S][M], z.ZodType>
>

export interface Results {
  odin: { state: OdinState; connect: OdinState; signIn: OdinState; signOut: OdinState }
  'odin.models': { usage: Usage }
  chat: {
    models: string[]
    list: SessionSummary[]
    read: ChatRead
    send: { session: string; turn: string }
    stop: { stopped: boolean }
  }
}

export interface LinkEvents {
  'odin/state': OdinState
  chat: ChatEvent
}

export type { Failure }
