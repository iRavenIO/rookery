import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { WebSocket } from 'ws'
import { start } from './host/main.ts'

const { ctx, port, helloFiber } = await start('s3cret')
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const page = await browser.newPage()
const errors: string[] = []
page.on('pageerror', (e) => errors.push(String(e)))
await page.goto(`http://127.0.0.1:${port}/?secret=s3cret`)
await page.waitForFunction(() => document.getElementById('out')!.textContent!.endsWith('done'), null, { timeout: 10000 })
const text = (await page.textContent('#out'))!
console.log(text)
assert.match(text, /^Hello, Ada, from the Host on Node /)
assert.match(text, /stream: 1,2,3/)
assert.match(text, /closed call: not_open/)
assert.deepEqual(errors, [])

await helloFiber.dispose()
const after = await page.evaluate(() => (globalThis as any).rookery.call('hello', 'greet', { name: 'Ada' }).then(() => 'answered', (e: any) => e.code))
console.log('after the plugin is unloaded:', after)
assert.equal(after, 'not_open')

const refused = await new Promise<string>((resolve) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/link?secret=wrong`)
  ws.on('open', () => resolve('opened'))
  ws.on('error', () => resolve('refused'))
})
console.log('a wrong secret:', refused)
assert.equal(refused, 'refused')

await browser.close()
await ctx.fiber.dispose()
console.log('PASS')
