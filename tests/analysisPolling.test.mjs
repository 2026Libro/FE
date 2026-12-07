import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startAnalysisPolling, startPolling, elapsedLabel } from '../src/analysisPolling.ts'
import { parseCaptureImage, temporaryRecognitionApi } from '../src/temporaryRecognitionApi.ts'

const flush = () => new Promise(resolve => setImmediate(resolve))

test('analysis polls every 3 seconds and stops as soon as DONE arrives', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const statuses = ['PENDING', 'PROCESSING', 'DONE']
  const updates = []
  let requests = 0
  const stop = startAnalysisPolling(async () => ({ status: statuses[requests++] }), data => updates.push(data.status), assert.fail)
  try {
    await flush()
    assert.deepEqual(updates, ['PENDING'])
    context.mock.timers.tick(2999)
    await flush()
    assert.equal(requests, 1)
    context.mock.timers.tick(1)
    await flush()
    assert.deepEqual(updates, ['PENDING', 'PROCESSING'])
    context.mock.timers.tick(3000)
    await flush()
    assert.deepEqual(updates, ['PENDING', 'PROCESSING', 'DONE'])
    context.mock.timers.tick(30000)
    await flush()
    assert.equal(requests, 3)
  } finally { stop(); context.mock.timers.reset() }
})

test('FAILED is terminal even if the returned result contains no detections', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  let requests = 0
  const updates = []
  const stop = startAnalysisPolling(async () => { requests++; return { status: 'FAILED', result: null } }, data => updates.push(data), assert.fail)
  try {
    await flush()
    context.mock.timers.tick(30000)
    await flush()
    assert.equal(requests, 1)
    assert.equal(updates[0].status, 'FAILED')
    assert.equal(updates[0].result, null)
  } finally { stop(); context.mock.timers.reset() }
})

test('slow requests never overlap and switching images aborts the old request and ignores late results', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const pending = []
  const updates = []
  const errors = []
  const stop = startAnalysisPolling(signal => new Promise(resolve => pending.push({ signal, resolve })), data => updates.push(data.status), error => errors.push(error))
  try {
    context.mock.timers.tick(9000)
    await flush()
    assert.equal(pending.length, 1)
    pending[0].resolve({ status: 'PROCESSING' })
    await flush()
    context.mock.timers.tick(3000)
    await flush()
    assert.equal(pending.length, 2)
    stop()
    assert.equal(pending[1].signal.aborted, true)
    pending[1].resolve({ status: 'DONE' })
    await flush()
    context.mock.timers.tick(30000)
    await flush()
    assert.deepEqual(updates, ['PROCESSING'])
    assert.equal(pending.length, 2)
    assert.deepEqual(errors, [])
  } finally { stop(); context.mock.timers.reset() }
})

test('temporary network errors retry after 3 seconds, and cleanup clears scheduled work', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  let requests = 0
  const errors = []
  const updates = []
  const stop = startAnalysisPolling(async () => {
    if (++requests === 1) throw new Error('Temporary network error')
    return { status: 'PROCESSING' }
  }, data => updates.push(data.status), error => errors.push(error.message))
  try {
    await flush()
    assert.deepEqual(errors, ['Temporary network error'])
    context.mock.timers.tick(3000)
    await flush()
    assert.deepEqual(updates, ['PROCESSING'])
    stop()
    context.mock.timers.tick(30000)
    await flush()
    assert.equal(requests, 2)
  } finally { stop(); context.mock.timers.reset() }
})

test('a timed-out request is aborted and a late response cannot replace the next result', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const errors = []
  const updates = []
  let late
  let signal
  let requests = 0
  const stop = startAnalysisPolling(currentSignal => {
    if (++requests === 1) { signal = currentSignal; return new Promise(resolve => { late = resolve }) }
    return Promise.resolve({ status: 'DONE' })
  }, data => updates.push(data.status), error => errors.push(error.message))
  try {
    context.mock.timers.tick(15000)
    await flush()
    assert.equal(signal.aborted, true)
    assert.match(errors[0], /15초/)
    context.mock.timers.tick(3000)
    await flush()
    assert.deepEqual(updates, ['DONE'])
    late({ status: 'PENDING' })
    await flush()
    assert.deepEqual(updates, ['DONE'])
    assert.equal(requests, 2)
  } finally { stop(); context.mock.timers.reset() }
})

test('polling integrates with authenticated analysis parsing and exposes completed call numbers and xywh boxes', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const original = globalThis.fetch
  const source = { mode: 'http', baseUrl: 'https://ai.example.test', scenario: 'normal', apiKey: 'test-placeholder' }
  const image = parseCaptureImage({ id: 'IMG-1', scan_session_id: 'SCAN-1', slot_id: 'R-01-01', captured_at: '2026-12-04T03:00:00Z', ocr_status: 'PENDING', image_url: '/scan-images/IMG-1/file' }, 'SCAN-1', source.baseUrl)
  let requests = 0
  const updates = []
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'https://ai.example.test/scan-images/IMG-1/analysis')
    assert.equal(options.headers['X-API-Key'], 'test-placeholder')
    const status = ++requests < 3 ? 'PROCESSING' : 'DONE'
    return Response.json({ image_id: 'IMG-1', scan_session_id: 'SCAN-1', slot_id: 'R-01-01', ocr_status: status, ocr_error: null,
      result: status === 'DONE' ? { book_count: 1, books: [{ anchor_id: 'A001', identification_status: 'SUGGESTED', title_candidate: '예시 도서', call_number_candidate: '811.36 김66가', bbox: [10, 20, 30, 40], bbox_format: 'xywh', score: 0.88 }] } : null })
  }
  const stop = startAnalysisPolling(signal => temporaryRecognitionApi.analysis(source, image, signal), data => updates.push(data), assert.fail)
  try {
    await flush()
    context.mock.timers.tick(3000)
    await flush()
    context.mock.timers.tick(3000)
    await flush()
    assert.deepEqual(updates.map(item => item.status), ['PROCESSING', 'PROCESSING', 'DONE'])
    assert.equal(updates[2].result.bookCount, 1)
    assert.equal(updates[2].result.books[0].callNumber, '811.36 김66가')
    assert.deepEqual(updates[2].result.books[0].bbox, { x: 10, y: 20, width: 30, height: 40 })
    context.mock.timers.tick(30000)
    await flush()
    assert.equal(requests, 3)
  } finally { stop(); globalThis.fetch = original; context.mock.timers.reset() }
})

test('elapsed labels use real elapsed time, clamp future timestamps and support long analyses', () => {
  assert.equal(elapsedLabel(1000, 1000), '00:00')
  assert.equal(elapsedLabel(1000, 62500), '01:01')
  assert.equal(elapsedLabel(5000, 1000), '00:00')
  assert.equal(elapsedLabel(0, 3661000), '61:01')
})

test('capture discovery keeps polling an empty session and reveals a newly received image without manual refresh', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const updates = []
  let calls = 0
  const stop = startPolling(async () => ++calls === 1 ? [] : [{ id: 'IMG-new', status: 'PENDING' }], images => updates.push(images), assert.fail, () => false)
  try {
    await flush()
    assert.deepEqual(updates[0], [])
    context.mock.timers.tick(3000)
    await flush()
    assert.equal(updates[1][0].id, 'IMG-new')
    assert.equal(updates[1][0].status, 'PENDING')
    stop()
    context.mock.timers.tick(30000)
    await flush()
    assert.equal(calls, 2)
  } finally { stop(); context.mock.timers.reset() }
})
