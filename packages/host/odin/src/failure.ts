import { OdinError } from '@iraven/odin'
import { APIError } from 'openai'
import type { Failure } from '@iraven/rookery-contract'

/** A call to Odin that did not work, with the words for the person. */
export class OdinFailure extends Error {
  readonly failure: Failure
  constructor(failure: Failure) {
    super(failure.message)
    this.failure = failure
  }
}

const seconds = (value: string | null | undefined): number | undefined => {
  if (!value) return undefined
  if (/^\d+$/.test(value)) return Number(value)
  const at = Date.parse(value)
  return Number.isNaN(at) ? undefined : Math.max(0, Math.ceil((at - Date.now()) / 1000))
}

const SIGNED_OUT = 'Odin no longer accepts your key. Sign in again.'

/** Turns what a call threw into a failure. A failure without a status never reached Odin. */
export function read(error: unknown): Failure {
  if (error instanceof OdinFailure) return error.failure
  let status = 0
  let code = ''
  let message = ''
  let wait: number | undefined
  if (error instanceof OdinError) {
    ;({ status, code, message } = error)
    const after = error.details['retry_after']
    if (typeof after === 'number') wait = Math.ceil(after)
  } else if (error instanceof APIError) {
    status = error.status ?? 0
    code = error.code ?? ''
    const said = (error.error as { message?: unknown } | undefined)?.message
    message = typeof said === 'string' ? said : ''
    wait = seconds(error.headers?.get('retry-after'))
    // An error inside a stream has a code and no status.
    if (!status && (code || message)) status = 502
  }
  if (status === 401) return { code: 'signed_out', message: SIGNED_OUT }
  if (code === 'ceiling_reached') return { code: 'ceiling', message: 'Your spending limit is reached. Odin will answer again when the limit is renewed or raised.' }
  if (wait !== undefined) return { code: 'wait', message: `Odin is busy. Wait ${wait} ${wait === 1 ? 'second' : 'seconds'}.`, seconds: wait }
  if (status === 429) return { code: 'wait', message: 'Odin is busy. Wait a little.' }
  if (!status) return { code: 'unreachable', message: 'Odin cannot be reached. Check the network.' }
  return { code: 'refused', message: message ? `Odin refused: ${message.slice(0, 300)}` : `Odin refused with the status ${status}.` }
}
