import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addReviewTarget, captureBookCount, comparisonImages, integratedBookCount, reviewTargetKey, roundForImage } from '../src/recaptureReview.ts'

const image = { id: 'IMG-1', sessionId: 'SCAN-1', status: 'DONE', capturedAt: '2026-12-04T01:00:00Z', bookCount: 24 }
const later = { ...image, id: 'IMG-2', capturedAt: '2026-12-04T02:00:00Z', bookCount: 26 }
const book = { id: 'A001', title: '도서 후보', score: 0.88, bbox: { x: 0, y: 10, width: 20, height: 100 } }

test('capture round numbers require explicit unique server mapping, including arbitrary N rounds', () => {
  assert.equal(roundForImage([], image.id), undefined, 'timestamps alone do not establish a round')
  const rounds = [
    { id: 'R1', number: 1, imageIds: [image.id], bookCount: 24 },
    { id: 'R17', number: 17, imageIds: [later.id], bookCount: 26 },
  ]
  assert.equal(roundForImage(rounds, later.id).number, 17)
  assert.equal(roundForImage(rounds, image.id).bookCount, 24)
  assert.equal(roundForImage([...rounds, { ...rounds[1], imageIds: [image.id] }], image.id), undefined, 'ambiguous mapping must not assign a round')
  assert.equal(roundForImage([{ ...rounds[0], number: 0 }], image.id), undefined)
})

test('per-image reported counts, missing values and real zero remain distinct', () => {
  assert.equal(captureBookCount(image), 24)
  assert.equal(captureBookCount({ ...image, status: 'PENDING', bookCount: 0 }), null)
  assert.equal(captureBookCount({ ...image, status: 'DONE', bookCount: 0 }), 0)
  const analysis = { imageId: image.id, sessionId: image.sessionId, status: 'DONE', result: { bookCount: 26, books: [book] } }
  assert.equal(captureBookCount(image, analysis), 26, 'reported count may differ from a partial book list')
  assert.equal(captureBookCount(image, { ...analysis, imageId: later.id }), null)
  assert.equal(captureBookCount(image, { ...analysis, status: 'FAILED', result: null }), null)
})

test('final counts come only from completed integrated results, never a sum of captures', () => {
  assert.equal(integratedBookCount(), null)
  const result = { status: 'completed', bookCount: 26, roundIds: ['R1', 'R2'], books: [] }
  assert.equal(integratedBookCount(result), 26)
  assert.notEqual(integratedBookCount(result), image.bookCount + later.bookCount)
  assert.equal(integratedBookCount({ ...result, bookCount: 0 }), 0)
  assert.equal(integratedBookCount({ ...result, status: 'processing' }), null)
  assert.equal(integratedBookCount({ ...result, status: 'failed' }), null)
})

test('comparison defaults to two distinct captures and does not mutate timestamp order or invent another image', () => {
  const images = [image, later]
  const pair = comparisonImages(images, '', '')
  assert.equal(pair.before.id, image.id)
  assert.equal(pair.after.id, later.id)
  assert.deepEqual(images.map(item => item.id), ['IMG-1', 'IMG-2'])
  const same = comparisonImages(images, later.id, later.id)
  assert.notEqual(same.before.id, same.after.id)
  assert.equal(comparisonImages([image], '', '').before, undefined)
  assert.equal(comparisonImages([], '', '').after, undefined)
})

test('manual review areas are scoped to their capture, deduplicated and never inferred from scores', () => {
  const target = { image, book }
  const targets = addReviewTarget([], target)
  assert.equal(targets.length, 1)
  assert.equal(addReviewTarget(targets, target), targets)
  assert.equal(addReviewTarget(targets, { image: later, book }).length, 2, 'same anchor in another image is a separate region')
  assert.notEqual(reviewTargetKey(target), reviewTargetKey({ image: later, book }))
  assert.equal(addReviewTarget(targets, { image, book: { ...book, id: 'NO-BBOX', bbox: null, score: 0 } }), targets)
  assert.equal(addReviewTarget([], { image, book: { ...book, score: 1 } }).length, 1, 'administrator selection does not require a low-score threshold')
  assert.equal(targets.length, 1, 'adding another target must not mutate the old list')
})
