import { mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import { ANSWER, KEY, fakeOdin, type FakeOdin } from '../fake-odin/index.ts'
import { desktop, lockedBy, plain, screens, type Stage } from './stages.ts'

const message = (page: Page) => page.getByRole('textbox', { name: 'Message' })
const say = async (page: Page, text: string) => {
  await message(page).fill(text)
  await message(page).press('Enter')
}
const live = (page: Page) => page.locator('[data-live] p')

describe.each([
  ['a plain browser and the Host alone on Node', 'browser', plain],
  ['the app in Electron', 'electron', desktop],
] as const)('%s', (_, name, make) => {
  let odin: FakeOdin
  let profile: string
  let stage: Stage
  let page: Page
  const errors: string[] = []
  const watch = (next: Page) => {
    next.setDefaultTimeout(15_000)
    next.on('pageerror', (error) => errors.push(error.message))
    next.on('console', (line) => line.type() === 'error' && errors.push(line.text()))
    page = next
  }

  beforeAll(async () => {
    odin = await fakeOdin()
    profile = await mkdtemp(join(tmpdir(), 'rookery-e2e-'))
    stage = make(profile)
    watch(await stage.open())
  })
  afterAll(async () => {
    await stage.close().catch(() => {})
    await odin.close()
    await rm(profile, { recursive: true, force: true })
  })

  test('the page has no Node and no secret in its address', async () => {
    await page.getByRole('heading', { name: 'Welcome to Rookery' }).waitFor()
    expect(await page.evaluate(() => [typeof (globalThis as any).process, typeof (globalThis as any).require])).toEqual(['undefined', 'undefined'])
    expect(page.url()).not.toContain('secret')
  })

  test('connects, signs in with a key, and shows the organization and the person', async () => {
    await page.getByLabel(/Address/).fill(`${odin.url}/wrong`)
    await page.getByRole('button', { name: 'Continue' }).click()
    await page.getByText('There is no Odin at this address.').waitFor()
    await page.getByLabel(/Address/).fill(odin.url)
    await page.getByRole('button', { name: 'Continue' }).click()
    await page.getByLabel('Your key').fill('not-the-key')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.getByText('Odin does not accept this key.').waitFor()
    await page.getByLabel('Your key').fill(KEY)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.getByRole('heading', { name: 'Hello, Ada Lovelace' }).waitFor()
    await page.getByText('iRaven', { exact: true }).waitFor()
    expect(await page.getByRole('navigation', { name: 'Apps' }).getByRole('button').allTextContents()).toEqual(['Chats', 'Settings'])
  })

  test('a question from Home is answered in pieces', async () => {
    await page.getByLabel('Ask Rookery').fill('What happens to my chats?')
    await page.getByLabel('Ask Rookery').press('Enter')
    await live(page).waitFor()
    const lengths = new Set<number>()
    while (await live(page).count()) {
      const text = await live(page).textContent({ timeout: 500 }).catch(() => null)
      if (text) {
        expect(ANSWER.startsWith(text.trimEnd())).toBe(true)
        lengths.add(text.length)
      }
    }
    expect(lengths.size).toBeGreaterThan(3)
    await page.getByText(ANSWER).waitFor()
    await page.getByText('chat, 81 tokens').waitFor()
    expect(odin.asked.at(-1)).toMatchObject({ model: 'chat', messages: [{ role: 'user', content: 'What happens to my chats?' }] })
  })

  test('the models are those of the installation, and another one can be chosen', async () => {
    await page.getByRole('button', { name: 'New chat' }).click()
    await page.getByRole('combobox', { name: 'Model' }).click()
    expect(await page.getByRole('option').allTextContents()).toEqual(['chat', 'chat.fast', 'chat.strong', 'chat.strongest', 'small', 'embed'])
    await page.getByRole('option', { name: 'chat.fast' }).click()
  })

  test('a second answer is stopped halfway', async () => {
    odin.mode = 'slow'
    await say(page, 'Tell me everything')
    await vi.waitFor(async () => expect((await live(page).textContent({ timeout: 1000 }))!.length).toBeGreaterThan(20), { timeout: 10_000 })
    await page.getByRole('button', { name: 'Stop' }).click()
    await page.getByText('Stopped', { exact: true }).waitFor()
    await vi.waitFor(() => expect(odin.left).toBe(1))
    expect(odin.asked.at(-1)?.model).toBe('chat.fast')
    expect(await page.getByText(/^Rookery keeps/).textContent()).not.toBe(ANSWER)
    odin.mode = 'answer'
  })

  test.runIf(name === 'browser')('two windows see the same answer being written', async () => {
    const second = await page.context().browser()!.newPage()
    watch(second)
    const first = stage.page
    page = first
    await second.goto((await readFile(join(profile, 'address'), 'utf8')).trim())
    await second.getByRole('heading', { name: 'Hello, Ada Lovelace' }).waitFor()
    odin.mode = 'slow'
    await say(first, 'For both of us')
    await live(first).waitFor()
    await second.evaluate((hash) => void (location.hash = hash), new URL(first.url()).hash)
    await vi.waitFor(async () => expect((await live(second).textContent({ timeout: 1000 }))!.length).toBeGreaterThan(30), { timeout: 10_000 })
    await second.getByRole('button', { name: 'Stop' }).click()
    await first.getByText('Stopped', { exact: true }).nth(1).waitFor()
    expect(await second.getByRole('log').innerText()).toBe(await first.getByRole('log').innerText())
    await second.close()
    odin.mode = 'answer'
  })

  test('both chats are there after a close and a new start', async () => {
    await stage.close()
    watch(await stage.open())
    if (name === 'browser') {
      await page.getByLabel('Your key').fill(KEY)
      await page.getByRole('button', { name: 'Sign in' }).click()
    }
    await page.getByRole('heading', { name: 'Hello, Ada Lovelace' }).waitFor()
    await page.getByRole('navigation', { name: 'Apps' }).getByRole('button', { name: 'Chats' }).click()
    const chats = page.getByRole('navigation', { name: 'Chats' })
    await chats.getByRole('button', { name: /What happens to my chats/ }).click()
    await page.getByText(ANSWER).waitFor()
    await chats.getByRole('button', { name: /Tell me everything/ }).click()
    await page.getByText('Stopped', { exact: true }).first().waitFor()
  })

  test('the settings say who is signed in and what was used', async () => {
    await page.getByRole('button', { name: 'Ada Lovelace' }).click()
    await page.getByText('$31.87').waitFor()
    await page.getByText('63% used').waitFor()
    await page.getByText(name === 'electron' ? 'Kept in the keychain of this computer' : /Kept until Rookery closes/).waitFor()
    await page.getByTitle('Home').click()
  })

  test('429 says how long to wait, and the question can be sent again', async () => {
    odin.mode = '429'
    await page.getByLabel('Ask Rookery').fill('Are you there?')
    await page.getByLabel('Ask Rookery').press('Enter')
    await page.getByText('Odin is busy. Wait 7 seconds.').waitFor()
    odin.mode = 'answer'
    await page.getByRole('button', { name: 'Send again' }).click()
    await page.getByText(ANSWER).waitFor()
    expect(odin.asked.at(-1)?.messages).toEqual([{ role: 'user', content: 'Are you there?' }])
  })

  test('a limit that is reached is said, and nothing is tried again', async () => {
    odin.mode = 'ceiling'
    const before = odin.asked.length
    await say(page, 'One more')
    await page.getByText(/Your spending limit is reached/).waitFor()
    expect(await page.getByRole('button', { name: 'Send again' }).count()).toBe(0)
    expect(odin.asked.length).toBe(before + 1)
  })

  test('a stream that breaks keeps what arrived', async () => {
    odin.mode = 'broken'
    await say(page, 'And now?')
    await page.getByText('The answer broke off before its end.').waitFor()
    expect(await page.getByText('Rookery keeps every chat on this', { exact: true }).count()).toBe(1)
    odin.mode = 'answer'
  })

  test('a Host that is killed comes back, and the turn it left is marked', async () => {
    odin.mode = 'slow'
    await page.getByRole('button', { name: 'New chat' }).click()
    await say(page, 'A long one')
    await vi.waitFor(async () => expect((await live(page).textContent({ timeout: 1000 }))!.length).toBeGreaterThan(10), { timeout: 10_000 })
    const before = await lockedBy(profile)
    watch(await stage.crash())
    expect(await lockedBy(profile)).not.toBe(before)
    if (name === 'browser') {
      await page.getByLabel('Your key').fill(KEY)
      await page.getByRole('button', { name: 'Sign in' }).click()
      await page.getByRole('navigation', { name: 'Apps' }).getByRole('button', { name: 'Chats' }).click()
      await page.getByRole('navigation', { name: 'Chats' }).getByRole('button', { name: /A long one/ }).click()
    }
    await page.getByText('Stopped, because Rookery closed').waitFor()
    odin.mode = 'answer'
    await say(page, 'Go on')
    await page.getByText(ANSWER).waitFor()
  })

  test('without a network the chats are read, and sending says why it fails', async () => {
    const port = Number(new URL(odin.url).port)
    await odin.close()
    await say(page, 'Hello?')
    await page.getByText('Odin cannot be reached. Check the network.').waitFor()
    await page.getByText('Odin cannot be reached', { exact: true }).waitFor()
    await page.getByRole('navigation', { name: 'Chats' }).getByRole('button', { name: /What happens to my chats/ }).click()
    await page.getByText(ANSWER).waitFor()
    odin = await fakeOdin(port)
    await page.getByText('Odin cannot be reached', { exact: true }).waitFor({ state: 'detached', timeout: 25_000 })
  })

  test('401 signs out and says why', async () => {
    odin.mode = '401'
    await say(page, 'Still me?')
    await page.getByText('You were signed out').waitFor()
    await page.getByText('Odin no longer accepts your key. Sign in again.').waitFor()
    odin.mode = 'answer'
    await page.getByLabel('Your key').fill(KEY)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.getByRole('heading', { name: 'Hello, Ada Lovelace' }).waitFor()
  })

  test('every page fits one narrow column, with no text under 12 px', async () => {
    await page.setViewportSize({ width: 390, height: 780 })
    for (const at of ['#/home', '#/chat', '#/chat/new', '#/settings', '#/welcome']) {
      await page.evaluate((hash) => void (location.hash = hash), at)
      await page.waitForTimeout(300)
      const { wide, small } = await page.evaluate(() => ({
        wide: document.documentElement.scrollWidth,
        small: [...document.querySelectorAll('body *')].filter((e) => e.textContent?.trim() && parseFloat(getComputedStyle(e).fontSize) < 12).length,
      }))
      expect([at, wide <= 390, small]).toEqual([at, true, 0])
    }
  })

  test('the key is in no file, no output and no error', async () => {
    const files = await readdir(profile, { recursive: true, withFileTypes: true })
    const texts = await Promise.all(files.filter((file) => file.isFile()).map((file) => readFile(join(file.parentPath, file.name), 'latin1').catch(() => '')))
    expect(texts.some((text) => text.includes('Are you there?'))).toBe(true)
    expect(texts.filter((text) => text.includes(KEY))).toHaveLength(0)
    expect(stage.printed).not.toContain(KEY)
    expect(stage.printed).not.toContain('secret=')
    // A browser reports the sockets that failed while the Host was away.
    expect(errors.filter((error) => !/WebSocket connection to/.test(error))).toEqual([])
  })
})

test.runIf(process.env['ROOKERY_SCREENS'])('pictures of Welcome, Home and a chat', async () => {
  const odin = await fakeOdin()
  const profile = await mkdtemp(join(tmpdir(), 'rookery-e2e-'))
  const stage = plain(profile)
  const page = await stage.open()
  await mkdir(screens, { recursive: true })
  const picture = async (name: string) => {
    for (const [size, width, height] of [['wide', 1200, 760], ['narrow', 390, 780]] as const) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(300)
      await page.screenshot({ path: join(screens, `${name}-${size}.png`) })
    }
  }
  await page.getByLabel(/Address/).waitFor()
  await picture('welcome')
  await page.getByLabel(/Address/).fill(odin.url)
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByLabel('Your key').fill(KEY)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByLabel('Ask Rookery').waitFor()
  await picture('home')
  await page.getByLabel('Ask Rookery').fill('What happens to my chats when I close the app?')
  await page.getByLabel('Ask Rookery').press('Enter')
  await page.getByText(ANSWER).waitFor()
  odin.mode = 'slow'
  await say(page, 'And if I stop an answer halfway?')
  await live(page).waitFor()
  await page.getByText('Rookery keeps every chat', { exact: false }).nth(1).waitFor()
  await page.getByRole('button', { name: 'Stop' }).click()
  await page.getByText('Stopped', { exact: true }).waitFor()
  await picture('chat')
  await page.evaluate(() => void (location.hash = '#/settings'))
  await page.getByText('63% used').waitFor()
  await picture('settings')
  await stage.close()
  await odin.close()
  await rm(profile, { recursive: true, force: true })
})
