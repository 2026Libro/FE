import assert from 'node:assert/strict'
import { test } from 'node:test'
import { locationLabel, parseBookLocation } from '../src/bookLocation.ts'

test('location separates zone, shelf and level without inventing finer coordinates', () => {
  assert.deepEqual(parseBookLocation('A-03 · 3단'), { zone: 'A', shelf: 'A-03', level: 3 })
  assert.equal(locationLabel('A-03 · 3단'), 'A구역 · A-03 서가 · 3단')
})
test('missing and unsupported locations stay unknown rather than using registered data', () => {
  assert.equal(parseBookLocation(null), null)
  assert.equal(locationLabel(null), '관측 위치 없음')
  assert.equal(parseBookLocation('A-03 · 0단'), null)
  assert.equal(parseBookLocation('위치 확인 중'), null)
  assert.equal(locationLabel('위치 확인 중'), '위치 확인 중')
})

test('KDC shelves preserve leading zeros and identify class, shelf and level', () => {
  assert.deepEqual(parseBookLocation('000-02 · 2단'), { zone: '000', shelf: '000-02', level: 2 })
  assert.equal(locationLabel('000-02 · 2단'), '000 총류 · 000-02 서가 · 2단')
  assert.equal(locationLabel('800-01 · 3단'), '800 문학 · 800-01 서가 · 3단')
})
