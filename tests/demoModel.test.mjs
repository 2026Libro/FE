import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advance, books, entries, fresh, latest, progress, read, storageKey } from '../src/demoModel.ts'

function withJob(type = 'scan', scenario = 'normal', zone = '300') {
  const state = fresh()
  state.jobs.unshift({ id: 'TEST-JOB', type, scenario, zone, book: type === 'recheck' ? books[0].id : null, state: 'running', start: 1000, end: null })
  return state
}
test('scan only appends observations in the requested zone after completion', () => {
  const before = withJob()
  assert.equal(advance(before, 12999), before)
  const after = advance(before, 13000)
  assert.equal(after.jobs[0].state, 'done')
  for (const book of books) assert.equal(entries(after, book).length, book.zone === '300' ? 2 : 1)
  assert.deepEqual(before.observations, {})
  assert.equal(progress(after.jobs[0], 15000), 100)
})
test('successful recheck updates only the target observation and preserves registered data and history', () => {
  const book = books[0], registered = book.registered
  const before = withJob('recheck')
  const after = advance(before, 13000)
  assert.equal(latest(after, book).verdict, 'normal')
  assert.equal(latest(after, book).place, registered)
  assert.equal(entries(after, book)[0].verdict, 'misplaced')
  assert.equal(entries(after, books[1]).length, 1)
  assert.equal(book.registered, registered)
})
test('review, failure and safety stop have separate outcomes', () => {
  const review = advance(withJob('recheck', 'uncertain'), 13000)
  assert.equal(review.jobs[0].state, 'review')
  assert.equal(latest(review, books[0]).verdict, 'uncertain')
  for (const scenario of ['failure', 'safety']) {
    const result = advance(withJob('recheck', scenario), 13000)
    assert.equal(result.jobs[0].state, scenario === 'failure' ? 'failed' : 'stopped')
    assert.deepEqual(result.observations, {})
  }
})
test('cancelled task never produces observations', () => {
  const state = withJob()
  state.jobs[0].state = 'cancelled'
  state.jobs[0].end = 2000
  assert.equal(advance(state, 20000), state)
  assert.deepEqual(state.observations, {})
})
test('demo storage restores valid state and recovers from unavailable or malformed data', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => { assert.equal(key, storageKey); return JSON.stringify(fresh()) } } })
    assert.deepEqual(read(), fresh())
    globalThis.localStorage.getItem = () => '{broken'
    assert.deepEqual(read(), fresh())
    globalThis.localStorage.getItem = () => JSON.stringify({ version: 1, environment: 'invalid' })
    assert.deepEqual(read(), fresh())
    globalThis.localStorage.getItem = () => { throw new Error('unavailable') }
    assert.deepEqual(read(), fresh())
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  }
})
