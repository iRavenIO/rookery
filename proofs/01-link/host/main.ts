import { fileURLToPath } from 'node:url'
import { Context } from 'cordis'
import { HostLink } from './link.ts'
import * as hello from './hello.ts'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export async function start(secret: string, port = 0) {
  const ctx = new Context()
  await ctx.plugin(HostLink, {
    port,
    secret,
    files: {
      '/': { path: here('../client/index.html'), type: 'text/html' },
      '/client.js': { path: here('../dist/client.js'), type: 'text/javascript' },
    },
  })
  await ctx.link.ready
  const helloFiber = ctx.plugin(hello)
  await helloFiber
  return { ctx, port: ctx.link.port, helloFiber }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { port } = await start(process.env.ROOKERY_SECRET ?? 'dev', Number(process.env.PORT ?? 0))
  console.log(`http://127.0.0.1:${port}/?secret=${process.env.ROOKERY_SECRET ?? 'dev'}`)
}
