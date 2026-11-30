import assert from 'node:assert/strict'
import { test } from 'node:test'
import { zoneCodes, zones, zoneLabel } from '../src/shelfClassification.ts'
import { books } from '../src/demoModel.ts'
import { parseBookLocation } from '../src/bookLocation.ts'

test('general collection contains exactly ten KDC classes in display order', () => {
  assert.deepEqual(zoneCodes, ['000', '100', '200', '300', '400', '500', '600', '700', '800', '900'])
  assert.equal(zoneLabel('000'), '000 총류')
  assert.equal(zoneLabel('800'), '800 문학')
  assert.equal(Object.keys(zones).length, 10)
})

test('sample registration and class filters agree with each book call number', () => {
  for (const book of books) {
    const expected = `${book.code[0]}00`
    assert.equal(book.zone, expected, book.id)
    assert.equal(parseBookLocation(book.registered).zone, expected, book.id)
  }
  assert.deepEqual([...new Set(books.map(book => book.zone))].sort(), zoneCodes)
})
