import { raw } from '@iraven/odin'
import { Context, Service } from 'cordis'
import OpenAI, { APIUserAbortError } from 'openai'
import { ROLES, schemas, type TokenUse, type Usage } from '@iraven/rookery-contract'
import { LinkError } from '@iraven/rookery-host-link'
import { OdinFailure } from '@iraven/rookery-host-odin'

declare module 'cordis' {
  interface Context {
    'odin.models': OdinModels
  }
}

export interface ModelMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export class OdinModels extends Service {
  static inject = ['odin', 'link']

  constructor(ctx: Context) {
    super(ctx, 'odin.models')
  }

  *[Service.init]() {
    yield this.ctx.link.expose('odin.models', schemas['odin.models'], {
      usage: () =>
        this.usage().catch((error: unknown) => {
          throw error instanceof OdinFailure ? new LinkError(error.failure.code, error.failure.message) : error
        }),
    })
  }

  /** The names this person can use, those of a role first. */
  async list(): Promise<string[]> {
    const { data } = await this.ctx.odin.use((client) => raw.huginn.listUsableModels(client.http, soon()))
    const names = data.map(({ id }) => id)
    return [...ROLES.filter((role) => names.includes(role)), ...names.filter((name) => !(ROLES as readonly string[]).includes(name))]
  }

  /** Gives the answer in pieces and returns what it used. Ends early, without an error, when the signal aborts. */
  async *stream(model: string, messages: ModelMessage[], signal: AbortSignal): AsyncGenerator<string, TokenUse | undefined> {
    let usage: TokenUse | undefined
    let finished = false
    // A second try would be a second bill, and the person decides on it.
    const answer = await this.ctx.odin
      .use((client) =>
        new OpenAI({ ...client.huginn.openai(), organization: null, project: null, maxRetries: 0 }).chat.completions.create(
          { model, messages, stream: true, stream_options: { include_usage: true } },
          { signal },
        ),
      )
      .catch((error: unknown) => {
        if (signal.aborted) return undefined
        throw error
      })
    if (!answer) return undefined
    try {
      for await (const { choices, usage: used } of answer) {
        if (used) usage = { input: used.prompt_tokens, output: used.completion_tokens }
        const [choice] = choices
        if (choice?.finish_reason) finished = true
        if (choice?.delta?.content) yield choice.delta.content
      }
    } catch (error) {
      if (signal.aborted || error instanceof APIUserAbortError) return usage
      throw broken()
    }
    if (!finished && !signal.aborted) throw broken()
    return usage
  }

  usage(): Promise<Usage> {
    return this.ctx.odin.use(async (client) => {
      const query = { tz: Intl.DateTimeFormat().resolvedOptions().timeZone }
      const { today, month, ceilings } = await raw.huginn.getMyUsage(client.http, { query }, soon())
      return {
        today,
        month,
        ceilings: ceilings.map((one) => ({ of: one.subject_kind, window: one.window, usedPercent: one.used_percent, resetsAt: one.resets_at })),
      }
    })
  }
}

const soon = () => ({ signal: AbortSignal.timeout(15_000) })
const broken = () => new OdinFailure({ code: 'broken', message: 'The answer broke off before its end.' })

export default OdinModels
