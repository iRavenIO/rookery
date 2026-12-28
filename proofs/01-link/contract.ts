export type Frame =
  | { t: 'call'; id: number; service: string; method: string; args: unknown }
  | { t: 'ok'; id: number; value: unknown }
  | { t: 'err'; id: number; code: string; message: string }
  | { t: 'item'; id: number; value: unknown }
  | { t: 'end'; id: number }
  | { t: 'cancel'; id: number }

export type Method = (args: any, signal: AbortSignal) => unknown
