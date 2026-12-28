import type { Context } from 'cordis'
import {} from './link.ts'

export const name = 'hello'
export const inject = ['link']

export function apply(ctx: Context) {
  ctx.link.expose(ctx, 'hello', {
    greet: ({ name }: { name: string }) => `Hello, ${name}, from the Host on Node ${process.versions.node}`,
    count: async function* ({ to }: { to: number }, signal: AbortSignal) {
      for (let n = 1; n <= to && !signal.aborted; n++) {
        await new Promise((r) => setTimeout(r, 20))
        yield n
      }
    },
  })
}
