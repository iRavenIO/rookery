import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { folder } from '../../../tests/support.ts'
import { Keychain, type Sealer } from '../src/keychain.ts'
import { mayRestart } from '../src/restart.ts'

const turned = (text: string) => [...text].reverse().join('')
const sealer = (works = true): Sealer => ({
  isEncryptionAvailable: () => works,
  encryptString: (text) => Buffer.from(turned(text)),
  decryptString: (sealed) => turned(sealed.toString()),
})

test('keeps a secret sealed, and gives it back after a new start', async () => {
  const path = join(await folder(onTestFinished), 'shell', 'secrets.json')
  const chain = new Keychain(path, sealer())
  expect(chain.answer({ t: 'secret', id: 1, do: 'get', name: 'odin.key' })).toEqual({ t: 'secret', id: 1 })
  expect(chain.answer({ t: 'secret', id: 2, do: 'set', name: 'odin.key', value: 'the-key' })).toMatchObject({ id: 2, kept: true })
  const file = await readFile(path, 'utf8')
  expect(file).not.toContain('the-key')
  const later = new Keychain(path, sealer())
  expect(later.answer({ t: 'secret', id: 3, do: 'get', name: 'odin.key' })).toEqual({ t: 'secret', id: 3, value: 'the-key' })
  later.answer({ t: 'secret', id: 4, do: 'delete', name: 'odin.key' })
  expect(later.answer({ t: 'secret', id: 5, do: 'get', name: 'odin.key' })).toEqual({ t: 'secret', id: 5 })
})

test('writes nothing where the system has no keychain', async () => {
  const path = join(await folder(onTestFinished), 'secrets.json')
  expect(new Keychain(path, sealer(false)).answer({ t: 'secret', id: 1, do: 'set', name: 'odin.key', value: 'x' })).toEqual({ t: 'secret', id: 1, kept: false })
  await expect(readFile(path)).rejects.toThrow('ENOENT')
})

test('a Host that dies over and over is given up', () => {
  const deaths: number[] = []
  expect([0, 1, 2, 3, 4].map((at) => mayRestart(deaths, at * 1000))).toEqual([true, true, true, true, true])
  expect(mayRestart(deaths, 5000)).toBe(false)
  expect(mayRestart(deaths, 120_000)).toBe(true)
})
