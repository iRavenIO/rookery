import { expect, test, vi } from 'vitest'
import type { ChatEvent, ChatRead, SessionRecord } from '@iraven/rookery-contract'
import { ChatStore, add, type ChatView } from '../src/store.ts'

const at = '2026-12-28T09:00:00.000Z'
const question: SessionRecord = { n: 2, at, kind: 'person.message', body: { turn: 't', text: 'Hi', agent: 'basic', model: 'chat' } }
const answer: SessionRecord = { n: 3, at, kind: 'model.message', body: { turn: 't', text: 'one two', model: 'chat' } }
const record = (one: SessionRecord): ChatEvent => ({ kind: 'record', session: 's', record: one })
const text = (from: number, piece: string): ChatEvent => ({ kind: 'text', session: 's', turn: 't', from, text: piece })
const start: ChatView = { records: [] }

test('an answer grows, and an event that came twice changes nothing', () => {
  const events = [record(question), record(question), text(0, 'one '), text(0, 'one '), text(4, 'two')]
  expect(events.reduce(add, start)).toEqual({ records: [question], live: { turn: 't', text: 'one two' } })
  expect([...events, record(answer), text(4, 'two')].reduce(add, start)).toEqual({ records: [question, answer] })
})

test('what happens while a chat is read is not lost and not doubled', async () => {
  let give = (_: ChatRead) => {}
  const store = new ChatStore({ list: async () => [], read: () => new Promise((resolve) => (give = resolve)) })
  const opened = store.open('s')
  store.take(text(0, 'one '))
  store.take(text(4, 'two'))
  give({ records: [question], live: { turn: 't', text: 'one ' }, n: 7 })
  await opened
  expect(store.view('s').get()).toEqual({ records: [question], live: { turn: 't', text: 'one two' } })
})

test('a read that broke is made again, one that was refused is shown', async () => {
  const read = vi.fn<(session: string) => Promise<ChatRead>>()
  read.mockRejectedValueOnce(Object.assign(new Error('gone'), { code: 'broken' })).mockResolvedValueOnce({ records: [question], n: 1 })
  const store = new ChatStore({ list: async () => [], read })
  await store.open('s')
  expect(store.view('s').get()).toEqual({ records: [question] })
  read.mockRejectedValueOnce(Object.assign(new Error('This chat does not exist.'), { code: 'not_found' }))
  await store.open('other')
  expect(store.view('other').get()).toEqual({ records: [], error: 'This chat does not exist.' })
})

test('after lost events the list and every open chat are read anew', async () => {
  const list = vi.fn(async () => [])
  const read = vi.fn(async () => ({ records: [question], n: 1 }))
  const store = new ChatStore({ list, read })
  await store.open('s')
  store.reset()
  await vi.waitFor(() => expect([list.mock.calls.length, read.mock.calls.length]).toEqual([1, 2]))
})
