// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import Layout from '@iraven/rookery-client-layout'
import * as welcome from '@iraven/rookery-client-welcome'
import { clientStub, signedIn, signedOut } from '../../../../tests/client.ts'

async function start(first = signedOut) {
  const stub = clientStub(first)
  await act(async () => {
    await stub.ctx.plugin(Layout, { root: stub.root })
    await stub.ctx.plugin(welcome)
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  return stub
}

test('asks for the address, then for the key, and goes home', async () => {
  const { call, odin } = await start()
  fireEvent.change(screen.getByLabelText(/Address/), { target: { value: 'odin.example.org' } })
  call.mockImplementationOnce(async () => odin.set({ ...signedOut, address: 'https://odin.example.org', brand: { name: 'iRaven', color: '' } }))
  await act(async () => void fireEvent.click(screen.getByText('Continue')))
  expect(call).toHaveBeenLastCalledWith('odin', 'connect', { address: 'odin.example.org' })
  fireEvent.change(screen.getByLabelText('Your key'), { target: { value: 'k' } })
  call.mockImplementationOnce(async () => odin.set(signedIn))
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Sign in' })))
  expect(call).toHaveBeenLastCalledWith('odin', 'signIn', { way: 'key', input: { key: 'k' } })
  await vi.waitFor(() => expect(location.hash).toBe('#/home'))
})

test('says at the field what is wrong', async () => {
  const { call } = await start()
  call.mockRejectedValueOnce(new Error('There is no Odin at this address.'))
  fireEvent.change(screen.getByLabelText(/Address/), { target: { value: 'x.example' } })
  await act(async () => void fireEvent.click(screen.getByText('Continue')))
  expect(screen.getByText('There is no Odin at this address.')).toBeTruthy()
})

test('comes up with the reason when the person is signed out', async () => {
  const { odin } = await start(signedIn)
  expect(location.hash).toBe('')
  await act(async () => {
    odin.set({ ...signedOut, address: 'https://odin.example.org', reason: 'Odin no longer accepts your key.' })
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  expect(location.hash).toBe('#/welcome')
  expect(screen.getByText('Odin no longer accepts your key.')).toBeTruthy()
})
