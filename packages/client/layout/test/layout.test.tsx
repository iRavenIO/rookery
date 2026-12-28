// @vitest-environment jsdom
import { act, screen } from '@testing-library/react'
import type { Context } from 'cordis'
import { expect, test } from 'vitest'
import Layout, { readAddress } from '@iraven/rookery-client-layout'
import { clientStub, signedIn } from '../../../../tests/client.ts'

async function start() {
  const stub = clientStub()
  await act(async () => void (await stub.ctx.plugin(Layout, { root: stub.root })))
  return stub
}
const page = (id: string) => ({
  name: id,
  inject: ['layout'],
  apply: (ctx: Context) => {
    ctx.layout.put('page', { id, order: 0, title: id, view: ({ param }) => <p>{`${id} ${param ?? ''}`}</p> })
    ctx.layout.put('top.right', { id, order: 0, view: () => <button>{`top ${id}`}</button> })
  },
})

test('reads an address', () => {
  expect(readAddress('')).toEqual({ page: 'home' })
  expect(readAddress('#/chat')).toEqual({ page: 'chat' })
  expect(readAddress('#/chat/ab-1')).toEqual({ page: 'chat', param: 'ab-1' })
  expect(readAddress('#secret=x')).toEqual({ page: 'home' })
})

test('shows what plugins put in its places, and no more when they go', async () => {
  const { ctx } = await start()
  const fiber = ctx.plugin(page('home'))
  await act(async () => void (await fiber))
  await act(async () => void (await ctx.plugin(page('notes'))))
  expect(screen.getByText('home')).toBeTruthy()
  expect(screen.getByText('iRaven')).toBeTruthy()
  await act(async () => {
    ctx.layout.go('notes', 'n1')
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  expect(screen.getByText('notes n1')).toBeTruthy()
  await act(() => fiber.dispose())
  expect(screen.queryByText('top home')).toBeNull()
  expect(screen.getByText('top notes')).toBeTruthy()
})

test('says how the connection stands', async () => {
  const { status, odin } = await start()
  act(() => odin.set({ ...signedIn, reachable: false }))
  expect(screen.getByText('Odin cannot be reached')).toBeTruthy()
  act(() => status.set({ is: 'broken' }))
  expect(screen.getByText('Connecting again')).toBeTruthy()
  act(() => status.set({ is: 'refused', code: 'secret', message: '' }))
  expect(screen.getByText('This window is not connected')).toBeTruthy()
})
