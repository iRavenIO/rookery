// @vitest-environment jsdom
import { expect, test } from 'vitest'
import * as look from '@iraven/rookery-client-look'
import { clientStub, signedIn } from '../../../../tests/client.ts'

const accent = () => {
  const text = [...document.adoptedStyleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText)).join()
  return /--color-primary:\s*(#[0-9a-f]{6})/.exec(text)?.[1]
}

test('takes the colour of the organization as its accent, and its own without one', async () => {
  const { ctx, odin } = clientStub()
  await ctx.plugin(look)
  expect(document.documentElement.dataset['theme']).toBe('light')
  expect(accent()).toBe('#ff8a5c')
  odin.set({ ...signedIn, brand: { name: 'Acme', color: '#2f7565' } })
  expect(accent()).toBe('#2f7565')
  odin.set({ ...signedIn, brand: { name: 'Acme', color: '' } })
  expect(accent()).toBe('#ff8a5c')
})
