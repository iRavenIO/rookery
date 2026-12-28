import type { Context } from 'cordis'
import { schemas, type ChatEvent, type ChatRead } from '@iraven/rookery-contract'
import type {} from '@iraven/rookery-host-agents'
import { LinkError } from '@iraven/rookery-host-link'
import { OdinFailure } from '@iraven/rookery-host-odin'
import type {} from '@iraven/rookery-host-odin-models'
import type {} from '@iraven/rookery-host-session-log'

export const name = 'chat'
export const inject = ['agents', 'session-log', 'odin.models', 'link']

export interface ChatConfig {
  /** The agent of a chat that names none. */
  agent?: string
}

export function apply(ctx: Context, config: ChatConfig = {}) {
  const log = ctx['session-log']
  const { link, agents } = ctx
  const live = new Map<string, { turn: string; text: string }>()
  const tell = (event: ChatEvent) => link.publish('chat', event)

  const known = (session: string) => {
    if (!log.has(session)) throw new LinkError('not_found', 'This chat does not exist.')
  }

  log.on('record', (session, record) => {
    if (record.kind === 'person.message') live.set(session, { turn: record.body.turn, text: '' })
    else if (record.kind !== 'session.started') live.delete(session)
    tell({ kind: 'record', session, record })
  })

  async function follow(session: string, turn: string, events: ReturnType<typeof agents.send>['events']) {
    for await (const event of events) {
      const writing = live.get(session)
      if (event.type !== 'text' || writing?.turn !== turn) continue
      const from = writing.text.length
      writing.text += event.text
      tell({ kind: 'text', session, turn, from, text: event.text })
    }
  }

  link.expose('chat', schemas.chat, {
    models: async () => {
      try {
        return await ctx['odin.models'].list()
      } catch (error) {
        throw error instanceof OdinFailure ? new LinkError(error.failure.code, error.failure.message) : error
      }
    },
    list: () => log.list(),
    async read({ session }): Promise<ChatRead> {
      known(session)
      // The number is taken first: what happens while the file is read comes to the Client twice and never not at all.
      const n = link.n
      const records = await log.read(session)
      const writing = live.get(session)
      return { records, n, ...(writing && { live: { ...writing } }) }
    },
    async send({ session: asked, agent = config.agent ?? 'basic', model, text }) {
      if (asked) known(asked)
      if (!agents.list().some(({ id }) => id === agent)) throw new LinkError('not_found', 'This agent is not here.')
      const session = asked ?? (await log.start())
      const { turn, events } = agents.send({ session, agent, model, text })
      void follow(session, turn, events)
      return { session, turn }
    },
    async stop({ session }) {
      known(session)
      return { stopped: await agents.stop(session) }
    },
  })
}
