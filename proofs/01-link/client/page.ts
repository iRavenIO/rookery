import type { Context } from 'cordis'
import {} from './link.ts'

export const name = 'page'
export const inject = ['link']

export async function apply(ctx: Context) {
  const out = document.getElementById('out')!
  const lines: string[] = []
  const show = (line: string) => {
    lines.push(line)
    out.textContent = lines.join('\n')
  }
  await ctx.link.ready
  show(await ctx.link.call<string>('hello', 'greet', { name: 'Ada' }))
  const seen: unknown[] = []
  await ctx.link.call('hello', 'count', { to: 3 }, (n) => seen.push(n))
  show(`stream: ${seen.join(',')}`)
  try {
    await ctx.link.call('files', 'read', { path: '/etc/passwd' })
    show('closed call: answered (wrong)')
  } catch (e) {
    show(`closed call: ${(e as { code?: string }).code}`)
  }
  ;(globalThis as any).rookery = { call: (s: string, m: string, a: unknown) => ctx.link.call(s, m, a) }
  show('done')
}
