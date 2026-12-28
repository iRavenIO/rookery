import { readFile, stat, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Context } from 'cordis'
import { expect, onTestFinished, test, vi } from 'vitest'
import { Profile, defaultDir, type PluginEntry } from '@iraven/rookery-host-profile'
import { folder } from '../../../../tests/support.ts'

async function start(dir: string, plugins: PluginEntry[] = []) {
  const ctx = new Context()
  const fiber = ctx.plugin(Profile, { dir, plugins })
  await fiber
  onTestFinished(() => ctx.fiber.dispose())
  return { ctx, fiber, profile: ctx.profile }
}

test('loads the list, passes settings, and leaves out what is switched off', async () => {
  const dir = await folder(onTestFinished)
  await writeFile(join(dir, 'profile.json'), JSON.stringify({ plugins: { two: { on: false }, three: { config: { b: 2 } } } }))
  const loaded: unknown[] = []
  const entry = (name: string, config?: object): PluginEntry => ({ name, plugin: { name, apply: (_: Context, own: unknown) => void loaded.push([name, own]) }, ...(config && { config }) })
  const { profile } = await start(dir, [entry('one'), entry('two'), entry('three', { a: 1, b: 1 })])
  await profile.load()
  expect(loaded).toEqual([['one', {}], ['three', { a: 1, b: 2 }]])
  expect(profile.list()).toEqual([{ name: 'one', state: 'ACTIVE' }, { name: 'two', state: 'OFF' }, { name: 'three', state: 'ACTIVE' }])
})

test('a plugin that fails does not stop the next one', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const bad = { name: 'bad', plugin: { name: 'bad', apply: () => { throw new Error('no') } } }
  const good = { name: 'good', plugin: { name: 'good', inject: ['profile'], apply: () => {} } }
  const { profile } = await start(await folder(onTestFinished), [bad, good])
  await profile.load()
  expect(profile.list().map(({ state }) => state)).toEqual(['FAILED', 'ACTIVE'])
})

test('keeps what a plugin writes, for its owner only', async () => {
  const dir = await folder(onTestFinished)
  const { profile } = await start(dir)
  expect(await profile.read('odin')).toBeUndefined()
  await profile.write('odin', { address: 'https://odin.example.org' })
  expect(await profile.read('odin')).toEqual({ address: 'https://odin.example.org' })
  if (process.platform !== 'win32') expect((await stat(join(dir, 'odin.json'))).mode & 0o777).toBe(0o600)
  await expect(profile.read('../odin')).rejects.toThrow('not a name')
})

test('a second Host on the profile is refused, a dead one leaves no lock behind', async () => {
  const dir = await folder(onTestFinished)
  await writeFile(join(dir, 'host.lock'), String(process.ppid))
  await expect(start(dir)).rejects.toThrow('running already')
  const long = new Date(Date.now() - 60_000)
  await utimes(join(dir, 'host.lock'), long, long)
  await (await start(dir)).fiber.dispose()
  await writeFile(join(dir, 'host.lock'), '999999999')
  const { fiber } = await start(dir)
  expect(await readFile(join(dir, 'host.lock'), 'utf8')).toBe(String(process.pid))
  await fiber.dispose()
  await expect(stat(join(dir, 'host.lock'))).rejects.toThrow('ENOENT')
})

test('the folder of each system', () => {
  expect(defaultDir('darwin', {})).toMatch(/Library\/Application Support\/Rookery$/)
  expect(defaultDir('win32', { APPDATA: '/roaming' })).toMatch(/roaming.Rookery$/)
  expect(defaultDir('linux', { XDG_CONFIG_HOME: '/x' })).toBe('/x/Rookery')
  expect(defaultDir('linux', { ROOKERY_PROFILE: '/own' })).toBe('/own')
})
