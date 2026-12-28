// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react'
import type { Context } from 'cordis'
import { expect, test, vi } from 'vitest'
import * as home from '@iraven/rookery-client-home'
import Layout from '@iraven/rookery-client-layout'
import { clientStub, signedOut } from '../../../../tests/client.ts'

async function start() {
  const stub = clientStub()
  await act(async () => {
    await stub.ctx.plugin(Layout, { root: stub.root })
    await stub.ctx.plugin(home)
  })
  return stub
}

test('shows the tiles that plugins bring, and nothing else', async () => {
  const { ctx } = await start()
  expect(screen.getByText('Hello, Ada Lovelace')).toBeTruthy()
  expect(screen.getByRole('navigation', { name: 'Apps' }).children).toHaveLength(0)
  const tile = { name: 'notes', inject: ['layout'], apply: (own: Context) => void own.layout.put('home.tiles', { id: 'notes', order: 1, label: 'Notes', icon: null, tint: 'sea', page: 'notes' }) }
  await act(async () => void (await ctx.plugin(tile)))
  fireEvent.click(screen.getByText('Notes'))
  expect(location.hash).toBe('#/notes')
})

test('the bar starts a chat with the role chat', async () => {
  const { call } = await start()
  call.mockResolvedValueOnce({ session: 's1', turn: 't1' })
  fireEvent.change(screen.getByLabelText('Ask Rookery'), { target: { value: 'Hello' } })
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Ask' })))
  expect(call).toHaveBeenCalledWith('chat', 'send', { model: 'chat', text: 'Hello' })
  await vi.waitFor(() => expect(location.hash).toBe('#/chat/s1'))
})

test('without a sign-in it leads there', async () => {
  const { odin } = await start()
  act(() => odin.set(signedOut))
  expect(screen.queryByLabelText('Ask Rookery')).toBeNull()
  fireEvent.click(screen.getByText('Sign in to ask'))
  expect(location.hash).toBe('#/welcome')
})
