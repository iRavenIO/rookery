import { mkdir, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { join } from 'node:path'
import { Context } from 'cordis'
import { expect, onTestFinished, test } from 'vitest'
import { HostLink } from '@iraven/rookery-host-link'
import { folder } from '../../../../tests/support.ts'

test('serves the Client and nothing outside its folder', async () => {
  const dir = await folder(onTestFinished)
  const client = join(dir, 'client')
  await mkdir(client)
  await writeFile(join(client, 'index.html'), '<!doctype html>')
  await writeFile(join(dir, 'key.js'), 'outside')
  const ctx = new Context()
  await ctx.plugin(HostLink, { client })
  onTestFinished(() => ctx.fiber.dispose())
  const port = await ctx.link.listen()
  const get = (path: string, method = 'GET') =>
    new Promise<{ status: number | undefined; csp: unknown }>((resolve) =>
      request({ host: '127.0.0.1', port, path, method }, (res) => (res.resume(), resolve({ status: res.statusCode, csp: res.headers['content-security-policy'] }))).end(),
    )
  expect(await get('/')).toMatchObject({ status: 200, csp: expect.stringContaining("default-src 'none'") })
  for (const path of ['/../key.js', '/%2e%2e/key.js', '/..%2fkey.js', '/%', '/none.js']) expect((await get(path)).status).toBe(404)
  expect((await get('/', 'POST')).status).toBe(404)
  expect(ctx.link.secret.length).toBeGreaterThanOrEqual(43)
})

test('a port that is taken is refused, and another can be tried', async () => {
  const [one, two] = [new Context(), new Context()]
  await one.plugin(HostLink)
  await two.plugin(HostLink)
  onTestFinished(async () => {
    await one.fiber.dispose()
    await two.fiber.dispose()
  })
  const port = await one.link.listen()
  await expect(two.link.listen(port)).rejects.toMatchObject({ code: 'EADDRINUSE' })
  expect(await two.link.listen()).not.toBe(port)
})
