import { z } from 'zod'

export const PROTOCOL = 1
/** The versions this build can speak. */
export const ACCEPTS: readonly number[] = [1]

/** Why a connection was ended. The number is the WebSocket close code. */
export const BYE = {
  bad_frame: 4000,
  version: 4001,
  hello_expected: 4002,
  secret: 4003,
  closing: 4004,
} as const
export type ByeCode = keyof typeof BYE

const id = z.int().positive()

/** What a Client may send. */
export const ClientFrame = z.discriminatedUnion('t', [
  z.strictObject({
    t: z.literal('hello'),
    protocol: z.int(),
    kind: z.enum(['window', 'browser', 'local']),
    can: z.array(z.string().max(64)).max(32),
    secret: z.string().max(256),
  }),
  z.strictObject({ t: z.literal('call'), id, service: z.string().max(64), method: z.string().max(64), args: z.unknown() }),
  z.strictObject({ t: z.literal('cancel'), id }),
  z.strictObject({ t: z.literal('sub'), id, event: z.string().max(128), after: z.int().nonnegative() }),
  z.strictObject({ t: z.literal('answer'), id: z.string().max(64), value: z.unknown() }),
])
export type ClientFrame = z.infer<typeof ClientFrame>

/** What the Host may send. */
export type HostFrame =
  | { t: 'hello'; protocol: number; can: string[] }
  /** `epoch` names this start of the Host, `n` is its last event, `asks` are the questions that still wait. */
  | { t: 'ready'; peer: string; epoch: string; n: number; asks: string[] }
  | { t: 'bye'; code: ByeCode; message: string }
  | { t: 'ok'; id: number; value: unknown }
  | { t: 'err'; id: number; code: string; message: string }
  | { t: 'item'; id: number; value: unknown }
  | { t: 'end'; id: number }
  | { t: 'event'; n: number; name: string; body: unknown }
  /** Events after the number asked for are gone. Read the state again; events follow after `n`. */
  | { t: 'reset'; id: number; n: number }
  | { t: 'ask'; id: string; kind: string; body: unknown }
  /** The ask needs no answer any more. */
  | { t: 'settled'; id: string }

/** One side of a connection, whatever carries it. */
export interface Wire<Out, In> {
  send(frame: Out): void
  close(code?: ByeCode): void
  onFrame(listener: (frame: In) => void): void
  onClose(listener: () => void): void
}
export type ClientWire = Wire<ClientFrame, HostFrame>
