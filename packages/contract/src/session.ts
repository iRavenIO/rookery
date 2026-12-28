export interface TokenUse {
  input: number
  output: number
}

/** Something that went wrong, in words a person can read. */
export interface Failure {
  code: 'signed_out' | 'wait' | 'ceiling' | 'unreachable' | 'broken' | 'refused' | 'agent'
  message: string
  /** How long to wait before the next try. Only with `wait`. */
  seconds?: number
}

export interface RecordBodies {
  'session.started': { format: 1 }
  'person.message': { turn: string; text: string; agent: string; model: string }
  'model.message': { turn: string; text: string; model: string; usage?: TokenUse }
  'model.failed': { turn: string; text: string; model: string; failure: Failure }
  /** `host`: the Host ended while the turn was running. */
  'turn.stopped': { turn: string; text: string; model: string; by: 'person' | 'host' }
}
export type RecordKind = keyof RecordBodies

/** One line of a session log. */
export type SessionRecord = {
  [K in RecordKind]: { n: number; at: string; kind: K; body: RecordBodies[K] }
}[RecordKind]

export interface SessionSummary {
  id: string
  title: string
  startedAt: string
  lastAt: string
}
