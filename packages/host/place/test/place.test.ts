import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { Context } from 'cordis'
import { expect, onTestFinished, test, vi } from 'vitest'
import { Place, environment, keychain, memory, type FromShell, type ToShell } from '@iraven/rookery-host-place'
import { folder, profileStub } from '../../../../tests/support.ts'

async function start(config: ConstructorParameters<typeof Place>[1], dir = '') {
  const ctx = new Context()
  ctx.provide('profile', profileStub(dir) as never)
  await ctx.plugin(Place, config)
  onTestFinished(() => ctx.fiber.dispose())
  return { ctx, place: ctx.place }
}

test('says what is here', async () => {
  expect((await start({ kind: 'desktop', vault: memory() })).place).toMatchObject({ kind: 'desktop', system: process.platform, folders: true, window: true })
  expect((await start({ kind: 'server', vault: memory() })).place).toMatchObject({ kind: 'server', folders: false, window: false })
})

test('on a server a secret comes from the environment, and one that is given is not kept', async () => {
  const { place } = await start({ kind: 'server', vault: environment({ ROOKERY_ODIN_KEY: 'from-env' }) })
  expect(await place.secret('odin.key')).toBe('from-env')
  expect(await place.keep('odin.key', 'typed')).toBe(false)
  expect(await place.secret('odin.key')).toBe('typed')
  await place.forget('odin.key')
  expect(await place.secret('odin.key')).toBeUndefined()
})

test('on a desktop the shell keeps it', async () => {
  const chain = new Map<string, string>()
  let tell = (_: FromShell) => {}
  let works = true
  const send = (message: ToShell) => {
    if (message.t !== 'secret') return
    const { id, name, value } = message
    if (message.do === 'set' && works) chain.set(name, value!)
    if (message.do === 'delete') chain.delete(name)
    const kept = chain.get(name)
    queueMicrotask(() => tell({ t: 'secret', id, kept: works, ...(kept !== undefined && { value: kept }) }))
  }
  const vault = () => keychain({ send, on: (listener) => (tell = listener) })
  const { place } = await start({ kind: 'desktop', vault: vault() })
  expect(await place.keep('odin.key', 'k')).toBe(true)
  const { place: later } = await start({ kind: 'desktop', vault: vault() })
  expect(await later.secret('odin.key')).toBe('k')
  await later.forget('odin.key')
  works = false
  const { place: bare } = await start({ kind: 'desktop', vault: vault() })
  expect(await bare.keep('odin.key', 'k')).toBe(false)
  expect(await bare.secret('odin.key')).toBe('k')
  expect(chain.size).toBe(0)
})

test('without a shell the address goes into a file, and the secret is not printed', async () => {
  const dir = await folder(onTestFinished)
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  const { ctx, place } = await start({ kind: 'server', vault: memory() }, dir)
  await place.opened(4310, 'hidden')
  expect(await readFile(join(dir, 'address'), 'utf8')).toBe('http://127.0.0.1:4310/#secret=hidden\n')
  if (process.platform !== 'win32') expect((await stat(join(dir, 'address'))).mode & 0o777).toBe(0o600)
  expect(log.mock.calls.flat().join()).not.toContain('hidden')
  await ctx.fiber.dispose()
  await expect(stat(join(dir, 'address'))).rejects.toThrow('ENOENT')
})
