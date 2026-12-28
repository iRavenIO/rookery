import type { Context } from 'cordis'
import type { AgentEvent, Turn } from '@iraven/rookery-host-agents'
import { OdinFailure } from '@iraven/rookery-host-odin'
import type {} from '@iraven/rookery-host-odin-models'
import type {} from '@iraven/rookery-host-session-log'

export const name = 'agent-basic'
export const inject = ['agents', 'session-log', 'odin.models']

export function apply(ctx: Context) {
  const log = ctx['session-log']
  const models = ctx['odin.models']

  async function* run({ id: turn, session, text: question, model, signal }: Turn): AsyncGenerator<AgentEvent> {
    await log.add(session, 'person.message', { turn, text: question, agent: 'basic', model })
    let text = ''
    try {
      const answer = models.stream(model, await log.messages(session), signal)
      while (true) {
        const step = await answer.next()
        if (step.done) {
          if (signal.aborted) break
          const usage = step.value
          await log.add(session, 'model.message', { turn, text, model, ...(usage && { usage }) })
          return yield { type: 'done' }
        }
        text += step.value
        yield { type: 'text', text: step.value }
      }
    } catch (error) {
      if (!(error instanceof OdinFailure)) throw error
      if (!signal.aborted) {
        await log.add(session, 'model.failed', { turn, text, model, failure: error.failure })
        return yield { type: 'failed', failure: error.failure }
      }
    }
    await log.add(session, 'turn.stopped', { turn, text, model, by: signal.reason === 'person' ? 'person' : 'host' })
  }

  ctx.agents.register({ id: 'basic', name: 'Basic', run })
}
