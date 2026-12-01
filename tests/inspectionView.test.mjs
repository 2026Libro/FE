import { zoneCodes } from '../src/shelfClassification.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { books, fresh, advance, latest } from '../src/demoModel.ts'
import { inspectionView } from '../src/inspectionView.ts'

test('summary misplaced count equals the exact misplaced books across all list pages', () => {
  const state = fresh()
  const all = inspectionView(state, books, '', 'all', 'all')
  const filtered = inspectionView(state, books, '', 'all', 'misplaced')
  const expected = all.matched.filter(book => latest(state, book).verdict === 'misplaced')
  assert.equal(all.counts.misplaced, filtered.matched.length)
  assert.deepEqual(filtered.matched.map(b => b.id), expected.map(b => b.id))
  assert.ok(expected.some(book => all.matched.indexOf(book) >= 6), 'fixture includes a misplaced book beyond page one')
  assert.ok(filtered.matched.every(book => latest(state, book).verdict !== 'uncertain'))
})

test('search and zone restrict summaries and every corresponding list identically', () => {
  const state = fresh()
  for (const zone of ['all', ...zoneCodes]) {
    for (const query of ['', books[0].title, '300-03', 'no-match']) {
      for (const filter of ['all', 'normal', 'misplaced', 'other']) {
        const view = inspectionView(state, books, query, zone, filter)
        assert.equal(view.counts[filter], view.matched.length)
        if (zone !== 'all') assert.ok(view.matched.every(book => book.zone === zone))
      }
    }
  }
})

test('latest recheck result removes the same book from summary and misplaced list', () => {
  const before = fresh()
  before.jobs.unshift({ id: 'RE-TEST', type: 'recheck', zone: '300', book: books[0].id, scenario: 'normal', state: 'running', start: 0, end: null })
  const initial = inspectionView(before, books, '', 'all', 'misplaced')
  const after = inspectionView(advance(before, 12000), books, '', 'all', 'misplaced')
  assert.equal(after.counts.misplaced, initial.counts.misplaced - 1)
  assert.equal(after.counts.misplaced, after.matched.length)
  assert.ok(!after.matched.some(book => book.id === books[0].id))
})
