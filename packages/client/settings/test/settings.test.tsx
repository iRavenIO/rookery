// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import Layout from '@iraven/rookery-client-layout'
import * as settings from '@iraven/rookery-client-settings'
import type { Usage } from '@iraven/rookery-contract'
import { clientStub, signedIn } from '../../../../tests/client.ts'

const usage: Usage = {
  today: { credits: 1_240_000, calls: 1 },
  month: { credits: 40, calls: 412 },
  ceilings: [{ of: 'user', window: 'month', usedPercent: 63, resetsAt: '2027-01-01T00:00:00Z' }],
}

async function start(answer: () => Promise<Usage>) {
  const stub = clientStub()
  stub.call.mockImplementation(async (_, method) => (method === 'usage' ? answer() : undefined))
  location.hash = '#/settings'
  await act(async () => {
    await stub.ctx.plugin(Layout, { root: stub.root })
    await stub.ctx.plugin(settings)
  })
  return stub
}

test('says who is signed in, what was used, and signs out', async () => {
  const { call } = await start(async () => usage)
  for (const text of ['iRaven', 'https://odin.example.org', 'Kept in the keychain of this computer', '$1.24', '1 call', 'less than $0.01', '412 calls', 'Your monthly limit', '63% used']) {
    expect(screen.getAllByText(text).length).toBeGreaterThan(0)
  }
  await act(async () => void fireEvent.click(screen.getByText('Sign out')))
  expect(call).toHaveBeenLastCalledWith('odin', 'signOut', {})
})

test('says why the cost cannot be shown, and that a key is not kept', async () => {
  const { odin } = await start(() => Promise.reject(new Error('Odin cannot be reached.')))
  expect(screen.getByText('Odin cannot be reached.')).toBeTruthy()
  act(() => odin.set({ ...signedIn, kept: false }))
  expect(screen.getByText(/Kept until Rookery closes/)).toBeTruthy()
})

test('money', () => {
  expect([0, 1, 10_000, 1_999_999].map(settings.money)).toEqual(['$0.00', 'less than $0.01', '$0.01', '$2.00'])
})
