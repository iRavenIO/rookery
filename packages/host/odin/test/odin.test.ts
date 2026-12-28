import { Context } from 'cordis'
import { expect, onTestFinished, test, vi } from 'vitest'
import { Odin } from '@iraven/odin'
import { OdinService, address, type OdinConfig } from '@iraven/rookery-host-odin'
import { Place, memory } from '@iraven/rookery-host-place'
import { KEY, fakeOdin, type FakeOdin } from '../../../../tests/fake-odin/index.ts'
import { linkStub, profileStub } from '../../../../tests/support.ts'

async function start({ values = new Map<string, string>(), files = {}, config = {} }: { values?: Map<string, string>; files?: Record<string, unknown>; config?: OdinConfig } = {}) {
  const ctx = new Context()
  const link = linkStub()
  const profile = profileStub('', files)
  ctx.provide('profile', profile as never)
  ctx.provide('link', link as never)
  await ctx.plugin(Place, { kind: 'server', vault: memory(values) })
  await ctx.plugin(OdinService, config)
  onTestFinished(() => ctx.fiber.dispose())
  return { ctx, link, odin: ctx.odin, files, values }
}
async function fake(port = 0): Promise<FakeOdin> {
  const odin = await fakeOdin(port)
  odin.tellsWho = true
  onTestFinished(() => odin.close())
  return odin
}
const signIn = (link: ReturnType<typeof linkStub>, key = KEY) => link.call('odin.signIn', { way: 'key', input: { key } })

test('connects, signs in with a key, and keeps the key apart from the rest', async () => {
  const server = await fake()
  const { link, odin, files, values, ctx } = await start()
  const heard: string[] = []
  odin.on('signed-in', () => void heard.push('in'))
  expect(await link.call('odin.connect', { address: `${server.url}/` })).toMatchObject({ address: server.url, signedIn: false, brand: { name: 'iRaven', color: '#ff8a5c', logo: expect.stringMatching(/^data:image\/svg\+xml;base64,/) } })
  expect(await signIn(link, ` ${KEY}\n`)).toMatchObject({ signedIn: true, kept: false, me: { id: 'usr_ada', name: 'Ada Lovelace' }, ways: [{ id: 'key', name: 'Key' }] })
  expect(heard).toEqual(['in'])
  expect(values.get('odin.key')).toBe(KEY)
  expect(JSON.stringify([files, link.events, odin.state()])).not.toContain(KEY)
  expect(server.calls.filter(({ route }) => route.includes('brand')).every(({ withKey }) => !withKey)).toBe(true)
  await ctx.fiber.dispose()
  const again = await start({ files, values })
  expect(again.odin.state()).toMatchObject({ signedIn: true, me: { name: 'Ada Lovelace' }, brand: { name: 'iRaven' } })
})

test('a wrong key, a text that is no key, and an address without Odin are refused in plain words', async () => {
  const server = await fake()
  const { link, values } = await start()
  await expect(signIn(link)).rejects.toThrow('Give the address of Odin first.')
  await expect(link.call('odin.connect', { address: `${server.url}/nothing` })).rejects.toThrow('There is no Odin at this address.')
  await expect(link.call('odin.connect', { address: 'http://127.0.0.1:1' })).rejects.toMatchObject({ code: 'unreachable' })
  await link.call('odin.connect', { address: server.url })
  await expect(signIn(link, 'wrong')).rejects.toThrow('Odin does not accept this key.')
  await expect(signIn(link, 'two words')).rejects.toThrow('This is not a key.')
  expect(values.size).toBe(0)
})

test('a key signs in where Odin does not say whose it is, as it is today', async () => {
  const server = await fake()
  server.tellsWho = false
  const { link, odin } = await start()
  await link.call('odin.connect', { address: server.url })
  const state = await signIn(link)
  expect(state).toMatchObject({ signedIn: true })
  expect(state).not.toHaveProperty('me')
  await link.call('odin.signOut')
  await expect(signIn(link, 'wrong')).rejects.toThrow('Odin does not accept this key.')
  server.mayCall = false
  await expect(signIn(link)).rejects.toThrow('Make one with the scope huginn.call.')
  expect(odin.state().signedIn).toBe(false)
})

test('an address is made whole, and a key never travels without protection', () => {
  expect(address(' odin.example.org/ ')).toBe('https://odin.example.org')
  expect(address('https://example.org/odin/')).toBe('https://example.org/odin')
  expect(address('http://localhost:8080')).toBe('http://localhost:8080')
  expect(() => address('http://odin.example.org')).toThrow('https://')
  expect(() => address('https://a:b@odin.example.org')).toThrow('password')
  expect(() => address('not an address')).toThrow('not an address')
})

test('401 signs out with the reason and forgets the key', async () => {
  const server = await fake()
  const { link, odin, values } = await start()
  await link.call('odin.connect', { address: server.url })
  await signIn(link)
  const heard: unknown[] = []
  odin.on('signed-out', (reason) => void heard.push(reason))
  server.keyWorks = false
  const { raw } = await import('@iraven/odin')
  await expect(odin.use((client) => raw.huginn.listUsableModels(client.http))).rejects.toMatchObject({ failure: { code: 'signed_out' } })
  expect(odin.state()).toMatchObject({ signedIn: false, address: server.url, reason: 'Odin no longer accepts your key. Sign in again.' })
  expect(link.events.at(-1)).toMatchObject({ name: 'odin/state', body: { signedIn: false } })
  expect(heard).toEqual(['Odin no longer accepts your key. Sign in again.'])
  expect(values.size).toBe(0)
})

test('a key is not shown to another installation', async () => {
  const [one, two] = [await fake(), await fake()]
  const { link, values } = await start()
  await link.call('odin.connect', { address: one.url })
  await signIn(link)
  expect(await link.call('odin.connect', { address: two.url })).toMatchObject({ signedIn: false, address: two.url })
  expect(values.size).toBe(0)
  expect(two.calls.some(({ withKey }) => withKey)).toBe(false)
})

test('an Odin that is away is noticed, and noticed again when it is back', async () => {
  const server = await fake()
  const files = { odin: { address: server.url, way: 'key', me: { id: 'usr_ada', name: 'Ada' } } }
  const port = Number(new URL(server.url).port)
  await server.close()
  const { odin } = await start({ files, values: new Map([['odin.key', KEY]]), config: { retry: 50 } })
  expect(odin.state()).toMatchObject({ signedIn: true, me: { name: 'Ada' } })
  await vi.waitFor(() => expect(odin.state().reachable).toBe(false), { timeout: 8000 })
  await fake(port)
  await vi.waitFor(() => expect(odin.state()).toMatchObject({ reachable: true, me: { name: 'Ada Lovelace' } }), { timeout: 8000 })
}, 20_000)

test('a Host that nobody sits at signs in by itself', async () => {
  const server = await fake()
  const { odin } = await start({ values: new Map([['odin.key', KEY]]), config: { address: server.url } })
  expect(odin.state()).toMatchObject({ address: server.url, signedIn: true })
  await vi.waitFor(() => expect(odin.state()).toMatchObject({ me: { name: 'Ada Lovelace' }, brand: { name: 'iRaven' } }))
})

test('another way to sign in needs no change in who uses Odin', async () => {
  const server = await fake()
  const { ctx, link, odin } = await start()
  const fiber = ctx.plugin({
    name: 'browser-way',
    inject: ['odin'],
    apply: (own: Context) =>
      void own.odin.way({
        id: 'browser',
        name: 'Browser',
        signIn: async (at) => ({ client: new Odin({ baseUrl: at, key: KEY }), kept: true }),
        resume: async () => undefined,
        forget: async () => {},
      }),
  })
  await fiber
  await link.call('odin.connect', { address: server.url })
  expect(await link.call('odin.signIn', { way: 'browser', input: {} })).toMatchObject({ signedIn: true, kept: true })
  expect(await odin.use(async () => 'works')).toBe('works')
  await fiber.dispose()
  expect(odin.state().ways.map(({ id }) => id)).toEqual(['key'])
})
