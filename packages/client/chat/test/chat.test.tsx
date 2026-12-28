// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import * as chat from '@iraven/rookery-client-chat'
import Layout from '@iraven/rookery-client-layout'
import type { Failure, SessionRecord } from '@iraven/rookery-contract'
import { clientStub } from '../../../../tests/client.ts'

const at = '2026-12-28T09:00:00.000Z'
const question = (n: number, text: string): SessionRecord => ({ n, at, kind: 'person.message', body: { turn: `t${n}`, text, agent: 'basic', model: 'chat.fast' } })

async function start(records: SessionRecord[]) {
  const stub = clientStub()
  const sent = vi.fn()
  stub.call.mockImplementation(async (_, method, args) => {
    if (method === 'list') return [{ id: 's1', title: 'First chat', startedAt: at, lastAt: at }]
    if (method === 'models') return ['chat', 'chat.fast']
    if (method === 'read') return { records, n: 0 }
    sent(method, args)
    return { session: 's1', turn: 't9' }
  })
  location.hash = '#/chat/s1'
  await act(async () => {
    await stub.ctx.plugin(Layout, { root: stub.root })
    await stub.ctx.plugin(chat)
  })
  return { ...stub, sent }
}
const failed = (failure: Failure, text = ''): SessionRecord[] => [question(2, 'Why?'), { n: 3, at, kind: 'model.failed', body: { turn: 't2', text, model: 'chat.fast', failure } }]

test('shows a chat, sends with the model it had, writes the answer as it comes, and stops', async () => {
  const { sent, event } = await start([question(2, 'Hello'), { n: 3, at, kind: 'model.message', body: { turn: 't2', text: 'Good day', model: 'chat.fast', usage: { input: 1, output: 2 } } }])
  expect(screen.getByText('First chat').closest('button')?.getAttribute('aria-current')).toBe('page')
  expect(screen.getByText('Good day')).toBeTruthy()
  expect(screen.getByText('chat.fast, 3 tokens')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'More' } })
  await act(async () => void fireEvent.keyDown(screen.getByLabelText('Message'), { key: 'Enter', shiftKey: true }))
  expect(sent).not.toHaveBeenCalled()
  await act(async () => void fireEvent.keyDown(screen.getByLabelText('Message'), { key: 'Enter' }))
  expect(sent).toHaveBeenCalledWith('send', { session: 's1', model: 'chat.fast', text: 'More' })
  act(() => {
    event({ kind: 'record', session: 's1', record: question(4, 'More') })
    event({ kind: 'text', session: 's1', turn: 't4', from: 0, text: 'Half' })
  })
  expect(screen.getByText('Half')).toBeTruthy()
  expect(screen.getByText('Writing')).toBeTruthy()
  await act(async () => void fireEvent.click(screen.getByText('Stop')))
  expect(sent).toHaveBeenLastCalledWith('stop', { session: 's1' })
  act(() => event({ kind: 'record', session: 's1', record: { n: 5, at, kind: 'turn.stopped', body: { turn: 't4', text: 'Half', model: 'chat.fast', by: 'person' } } }))
  expect(screen.getByText('Stopped')).toBeTruthy()
  expect(screen.queryByText('Writing')).toBeNull()
})

test('a question that failed can be sent again', async () => {
  const { sent } = await start(failed({ code: 'wait', message: 'Odin is busy. Wait 7 seconds.', seconds: 7 }, 'So far'))
  expect(screen.getByText('So far')).toBeTruthy()
  expect(screen.getByText('Odin is busy. Wait 7 seconds.')).toBeTruthy()
  await act(async () => void fireEvent.click(screen.getByText('Send again')))
  expect(sent).toHaveBeenCalledWith('send', { session: 's1', model: 'chat.fast', text: 'Why?' })
})

test('a limit that is reached offers no second try, a lost sign-in offers the sign-in', async () => {
  const { event } = await start(failed({ code: 'ceiling', message: 'Your spending limit is reached.' }))
  expect(screen.queryByText('Send again')).toBeNull()
  act(() => {
    event({ kind: 'record', session: 's1', record: question(4, 'x') })
    event({ kind: 'record', session: 's1', record: { n: 5, at, kind: 'model.failed', body: { turn: 't4', text: '', model: 'chat', failure: { code: 'signed_out', message: 'Sign in again.' } } } })
  })
  fireEvent.click(screen.getByText('Sign in'))
  expect(location.hash).toBe('#/welcome')
})

test('shows a model answer as text, whatever is in it', async () => {
  await start([question(2, 'x'), { n: 3, at, kind: 'model.message', body: { turn: 't2', text: '<img src=x onerror=alert(1)>', model: 'chat' } }])
  expect(document.querySelector('[role=log] img')).toBeNull()
  expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeTruthy()
})
