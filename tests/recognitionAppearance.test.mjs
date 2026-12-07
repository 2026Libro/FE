import assert from 'node:assert/strict'
import { test } from 'node:test'
import { identificationAppearance, identificationScoreLabel, inspectionAppearance } from '../src/recognitionAppearance.ts'

test('identification colors follow raw score boundaries, preserving zero and missing values', () => {
  for (const [score, color] of [
    [1, '#2563EB'], [0.9, '#2563EB'], [0.899999, '#EAB308'],
    [0.7, '#EAB308'], [0.699999, '#F97316'], [0.4, '#F97316'],
    [0.399999, '#DC2626'], [0, '#DC2626'],
    [null, '#9CA3AF'], [undefined, '#9CA3AF'], [NaN, '#9CA3AF'],
  ]) assert.equal(identificationAppearance(score).color, color)
})

test('displayed identification scores multiply by 100 without presenting accuracy or probability', () => {
  assert.equal(identificationScoreLabel(0.88), '88점')
  assert.equal(identificationScoreLabel(0.9), '90점')
  assert.equal(identificationScoreLabel(0), '0점')
  assert.equal(identificationScoreLabel(null), '미제공')
  assert.equal(identificationScoreLabel(undefined), '미제공')
  assert.equal(identificationScoreLabel(2.5), '250점', 'ranking scores must not be clamped to a probability range')
  assert.equal(identificationAppearance(0.88).label, '식별 점수 88점')
  assert.ok(!identificationScoreLabel(0.88).includes('%'))
})

test('inspection colors depend only on server status, not on AI identification scores', () => {
  assert.equal(inspectionAppearance('IN_ORDER').color, '#16A34A')
  assert.equal(inspectionAppearance('OUT_OF_ORDER').color, '#F97316')
  assert.equal(inspectionAppearance('OUT_OF_PLACE').color, '#DC2626')
  assert.equal(inspectionAppearance('UNIDENTIFIED').color, '#9CA3AF')
  assert.equal(inspectionAppearance(null).color, '#9CA3AF')
  assert.equal(inspectionAppearance(null).label, '미확인')
  assert.equal(inspectionAppearance('UNIDENTIFIED').label, '미확인')
  assert.equal(inspectionAppearance('UNKNOWN_NEW_STATUS').label, '미확인')
  assert.equal(inspectionAppearance('UNKNOWN_NEW_STATUS').color, '#9CA3AF')
  assert.notEqual(identificationAppearance(1).color, inspectionAppearance('IN_ORDER').color)
})
