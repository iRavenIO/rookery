import { randomUUID } from 'node:crypto'
import { Context, Service } from 'cordis'
import type { Failure } from '@iraven/rookery-contract'
import type {} from '@iraven/rookery-host-session-log'

declare module 'cordis' {
  interface Context {
    agents: Agents
  }
}

export interface Turn {
  readonly id: string
  readonly session: string
  readonly text: string
  readonly model: string
  readonly signal: AbortSignal
}

export type AgentEvent = { type: 'text'; text: string } | { type: 'done' } | { type: 'failed'; failure: Failure }

export interface Agent {
  id: string
  name: string
  run(turn: Turn): AsyncIterable<AgentEvent>
}

export type TurnEvent = AgentEvent | { type: 'stopped' }

export interface Started {
  turn: string
  events: AsyncIterable<TurnEvent>
}

interface Running {
  agent: string
  control: AbortController
  work: Promise<void>
}

const FELL: Failure = { code: 'agent', message: 'The agent stopped working before it was done.' }

export class Agents extends Service {
  static inject = ['session-log']
  private readonly known = new Map<string, Agent>()
  /** The last turn that was asked for in each session. The next one waits for it. */
  private readonly tails = new Map<string, Promise<void>>()
  private readonly running = new Map<string, Running>()
  private over = false

  constructor(ctx: Context) {
    super(ctx, 'agents')
  }

  async *[Service.init]() {
    const log = this.ctx['session-log']
    for (const { session, turn, model } of log.openTurns()) await log.add(session, 'turn.stopped', { turn, text: '', model, by: 'host' })
    yield async () => {
      this.over = true
      for (const { control } of this.running.values()) control.abort('host')
      await Promise.all(this.tails.values())
    }
  }

  register(agent: Agent) {
    return this.ctx.fiber.effect(() => {
      if (this.known.has(agent.id)) throw new Error(`there is an agent ${agent.id} already`)
      this.known.set(agent.id, agent)
      return async () => {
        this.known.delete(agent.id)
        const own = [...this.running.values()].filter((one) => one.agent === agent.id)
        for (const { control } of own) control.abort('host')
        await Promise.all(own.map(({ work }) => work))
      }
    }, `agents.register(${agent.id})`)
  }

  list(): { id: string; name: string }[] {
    return [...this.known.values()].map(({ id, name }) => ({ id, name }))
  }

  /** Starts a turn, or lets it wait until the one before it in the session has ended. */
  send({ session, agent, model, text }: { session: string; agent: string; model: string; text: string }): Started {
    if (!this.known.has(agent)) throw new Error(`There is no agent ${agent}.`)
    const turn = randomUUID()
    const channel = new Channel<TurnEvent>()
    const before = this.tails.get(session) ?? Promise.resolve()
    const work = before
      .then(() => this.run({ id: turn, session, text, model }, agent, channel))
      .catch((error: unknown) => {
        console.error(`A turn of the agent ${agent} could not be kept:`, error instanceof Error ? error.message : 'unknown')
        channel.push({ type: 'failed', failure: { code: 'agent', message: 'The chat could not be written to the disk.' } })
      })
      .finally(() => {
        channel.end()
        if (this.tails.get(session) === work) this.tails.delete(session)
      })
    this.tails.set(session, work)
    return { turn, events: channel }
  }

  /** Ends the turn that runs in a session. Resolves when its end is in the log. */
  async stop(session: string): Promise<boolean> {
    const running = this.running.get(session)
    running?.control.abort('person')
    await running?.work
    return running !== undefined
  }

  private async run(asked: Omit<Turn, 'signal'>, id: string, channel: Channel<TurnEvent>) {
    const agent = this.known.get(id)
    if (this.over || !agent) return channel.push({ type: 'failed', failure: FELL })
    const control = new AbortController()
    const { promise: work, resolve } = Promise.withResolvers<void>()
    this.running.set(asked.session, { agent: id, control, work })
    let text = ''
    let end: TurnEvent | undefined
    try {
      for await (const event of agent.run({ ...asked, signal: control.signal })) {
        if (event.type === 'text') {
          text += event.text
          channel.push(event)
        } else {
          end = event
          break
        }
      }
    } catch (error) {
      console.error(`The agent ${id} failed:`, error instanceof Error ? error.message : 'unknown')
      end = { type: 'failed', failure: FELL }
    }
    if (control.signal.aborted) end = { type: 'stopped' }
    end ??= { type: 'failed', failure: FELL }
    try {
      await this.close(asked, text, end, control.signal)
      channel.push(end)
    } finally {
      this.running.delete(asked.session)
      resolve()
    }
  }

  /** An agent writes its own end. One that did not gets it here, so that no turn stays open in the log. */
  private async close({ id: turn, session, model }: Omit<Turn, 'signal'>, text: string, end: TurnEvent, signal: AbortSignal) {
    const log = this.ctx['session-log']
    if (!log.openTurns().some((open) => open.turn === turn)) return
    if (end.type === 'stopped') await log.add(session, 'turn.stopped', { turn, text, model, by: signal.reason === 'person' ? 'person' : 'host' })
    else await log.add(session, 'model.failed', { turn, text, model, failure: end.type === 'failed' ? end.failure : FELL })
  }
}

/** Holds what was pushed until someone reads it. */
class Channel<T> implements AsyncIterable<T> {
  private readonly items: T[] = []
  private ended = false
  private wake = () => {}

  push(item: T) {
    this.items.push(item)
    this.wake()
  }
  end() {
    this.ended = true
    this.wake()
  }
  async *[Symbol.asyncIterator]() {
    while (true) {
      while (this.items.length) yield this.items.shift()!
      if (this.ended) return
      await new Promise<void>((resolve) => (this.wake = resolve))
    }
  }
}

export default Agents
