import assert from 'node:assert/strict'
import { test } from 'node:test'
import { orderForImage, orderImageForCapture, parseCaptureAnalysis, parseCaptureOrder, parseCaptureImages, parseCaptureImage, parseCaptureSessions, temporaryRecognitionApi } from '../src/temporaryRecognitionApi.ts'

const source = { mode: 'http', baseUrl: 'https://ai.example.test', scenario: 'normal', apiKey: 'fixture-only-key' }
const session = { id: 'SCAN-1', shelf_id: 'R-01', robot_id: 'R001', status: 'COMPLETED', started_at: '2026-12-04T03:00:00+00:00', finished_at: null }
const image = { id: 'IMG-1', scan_session_id: 'SCAN-1', slot_id: 'R-01-01', image_width: 2592, image_height: 1944, captured_at: '2026-12-04T03:00:00+00:00', received_at: null, ocr_status: 'PENDING', ocr_error: null, book_count: null, ocr_completed_at: null, image_url: '/scan-images/IMG-1/file' }

test('temporary sessions support paginated lists and sort latest first without shelves', () => {
  const newer = { ...session, id: 'SCAN-2', started_at: '2026-12-04T04:00:00Z' }
  assert.deepEqual(parseCaptureSessions({ items: [session, newer], total: 2 }).map(item => item.id), ['SCAN-2', 'SCAN-1'])
  assert.equal(parseCaptureSessions([session])[0].shelfId, 'R-01')
  assert.throws(() => parseCaptureSessions({ items: [session, session] }), /중복/)
  assert.throws(() => parseCaptureSessions({ items: [{ ...session, started_at: 'invalid' }] }), /시각/)
})

const analysisResponse = {
  image_id: 'IMG-1', scan_session_id: 'SCAN-1', slot_id: 'R-01-01', ocr_status: 'DONE', ocr_error: null,
  result: { image_ref: 'IMG-1', image_width: 2592, image_height: 1944, book_count: 21, books: [
    { anchor_id: 'A001', order: 1, title_candidate: '예시 도서', call_number_candidate: '811.36 김66가', identification_status: 'SUGGESTED', holding_confirmed: false, book_copy_id: null, score: 0.88, bbox: [10, 20, 100, 200], bbox_format: 'xywh' },
  ] },
}

test('analysis keeps suggested titles and ranking scores separate from confirmed holdings and probabilities', () => {
  const capture = parseCaptureImage(image, 'SCAN-1', source.baseUrl)
  const parsed = parseCaptureAnalysis(analysisResponse, capture)
  assert.equal(parsed.result.bookCount, 21)
  assert.equal(parsed.result.books.length, 1)
  assert.equal(parsed.result.books[0].status, 'SUGGESTED')
  assert.equal(parsed.result.books[0].holdingConfirmed, false)
  assert.equal(parsed.result.books[0].bookCopyId, null)
  assert.equal(parsed.result.books[0].score, 0.88)
  assert.equal(parsed.result.books[0].callNumber, '811.36 김66가')
  assert.deepEqual(parsed.result.books[0].bbox, { x: 10, y: 20, width: 100, height: 200 })
  const withBook = book => ({ ...analysisResponse, result: { ...analysisResponse.result, books: [{ ...analysisResponse.result.books[0], ...book }] } })
  assert.equal(parseCaptureAnalysis(withBook({ score: 2.5 }), capture).result.books[0].score, 2.5, 'ranking scores are not probabilities')
  assert.equal(parseCaptureAnalysis(withBook({ score: 0 }), capture).result.books[0].score, 0)
  assert.equal(parseCaptureAnalysis(withBook({ score: null }), capture).result.books[0].score, null)
  assert.equal(parseCaptureAnalysis(withBook({ bbox_format: 'xyxy' }), capture).result.books[0].bbox, null)
  assert.deepEqual(parseCaptureAnalysis(withBook({ bbox_format: undefined }), capture).result.books[0].bbox, { x: 10, y: 20, width: 100, height: 200 }, 'agreed default bbox format is xywh')
  assert.throws(() => parseCaptureAnalysis({ ...analysisResponse, image_id: 'OTHER' }, capture), /일치/)
  assert.throws(() => parseCaptureAnalysis({ ...analysisResponse, slot_id: 'OTHER' }, capture), /일치/)
  assert.throws(() => parseCaptureAnalysis(withBook({ score: Infinity }), capture), /점수/)
  for (const status of ['PENDING', 'PROCESSING', 'FAILED']) {
    const value = parseCaptureAnalysis({ ...analysisResponse, ocr_status: status, result: null }, capture)
    assert.equal(value.status, status)
    assert.equal(value.result, null)
  }
})

test('order-check preserves server placement states and matches captures explicitly without verification requests', () => {
  const capture = parseCaptureImage(image, 'SCAN-1', source.baseUrl)
  const order = {
    scan_session_id: 'SCAN-1', slot_id: 'R-01-01', out_of_order_count: 1, out_of_place_count: 0,
    images: [
      { image_ref: 'IMG-other', image_url: '/scan-images/OTHER/file', image_width: 2592, image_height: 1944, books: [{ observation_id: 'OBS-other', title: '다른 이미지', status: 'IN_ORDER', bbox: null }] },
      { image_ref: 'IMG-1', image_url: image.image_url, image_width: 2592, image_height: 1944, books: [{ observation_id: 'OBS-1', title: '현재 이미지', status: 'OUT_OF_ORDER', bbox: [1, 2, 3, 4] }] },
    ],
  }
  const parsed = parseCaptureOrder(order, 'SCAN-1', 'R-01-01', source.baseUrl)
  assert.deepEqual(orderForImage(parsed, capture).map(item => item.id), ['OBS-1'])
  assert.equal(orderImageForCapture(parsed, capture).id, '1')
  assert.equal(orderImageForCapture(parsed, capture).width, 2592)
  assert.equal(parsed.sequences['OBS-1'], 'OUT_OF_ORDER')
  assert.equal(parsed.result.detections[1].identificationStatus, null, 'placement status cannot imply identification')
  assert.equal(parsed.outOfOrderCount, 1)
  assert.deepEqual(orderForImage(parsed, { ...capture, id: 'unmatched', url: 'https://ai.example.test/unmatched' }), [])
  assert.equal(orderImageForCapture(parsed, { ...capture, id: 'unmatched', url: 'https://ai.example.test/unmatched' }), undefined)
  assert.throws(() => parseCaptureOrder(order, 'OTHER', 'R-01-01', source.baseUrl), /일치/)
})

test('analysis and order-check send auth and encoded scopes, with no dependency on missing BE endpoints', async () => {
  const original = globalThis.fetch
  const calls = []
  const capture = { ...parseCaptureImage(image, 'SCAN-1', source.baseUrl), id: 'IMG/1' }
  try {
    globalThis.fetch = async (url, options) => {
      calls.push(url)
      assert.equal(options.headers['X-API-Key'], source.apiKey)
      if (url.endsWith('/scan-images/IMG%2F1/analysis')) return Response.json({ ...analysisResponse, image_id: capture.id, result: null, ocr_status: 'PROCESSING' })
      if (url.endsWith('/scan-sessions/SCAN-1/slots/R%2F01/order-check')) return Response.json({ scan_session_id: 'SCAN-1', slot_id: 'R/01', images: [] })
      assert.fail('Unexpected endpoint')
    }
    assert.equal((await temporaryRecognitionApi.analysis(source, capture, new AbortController().signal)).status, 'PROCESSING')
    assert.equal((await temporaryRecognitionApi.order(source, 'SCAN-1', 'R/01', new AbortController().signal)).result.detections.length, 0)
    assert.equal(calls.length, 2)
  } finally { globalThis.fetch = original }
})

test('temporary image states preserve pending, failure, missing count and real zero without invented recognition results', () => {
  for (const status of ['PENDING', 'PROCESSING', 'DONE', 'FAILED']) {
    const parsed = parseCaptureImage({ ...image, ocr_status: status, ocr_error: status === 'FAILED' ? 'OCR stopped' : null }, 'SCAN-1', source.baseUrl)
    assert.equal(parsed.status, status)
    assert.equal(parsed.bookCount, null)
    assert.equal(parsed.url, 'https://ai.example.test/scan-images/IMG-1/file')
    assert.equal(parsed.error, status === 'FAILED' ? 'OCR stopped' : null)
  }
  assert.equal(parseCaptureImage({ ...image, book_count: 0 }, 'SCAN-1', source.baseUrl).bookCount, 0)
  assert.equal(parseCaptureImage({ ...image, image_width: null }, 'SCAN-1', source.baseUrl).width, 0)
  assert.throws(() => parseCaptureImage(image, 'OTHER', source.baseUrl), /세션/)
  assert.throws(() => parseCaptureImage({ ...image, ocr_status: 'NORMAL' }, 'SCAN-1', source.baseUrl), /분석 상태/)
  assert.throws(() => parseCaptureImage({ ...image, image_url: 'javascript:alert(1)' }, 'SCAN-1', source.baseUrl), /URL/)
  assert.throws(() => parseCaptureImage({ ...image, book_count: -1 }, 'SCAN-1', source.baseUrl))
  assert.throws(() => parseCaptureImages([image, image], 'SCAN-1', source.baseUrl), /중복/)
})

test('temporary integration uses only available GET endpoints, encoded IDs, auth and cancellation', async () => {
  const original = globalThis.fetch
  const calls = []
  const signal = new AbortController().signal
  const specialSession = { ...session, id: 'SCAN/1' }
  const specialImage = { ...image, id: 'IMG/1', scan_session_id: specialSession.id }
  try {
    globalThis.fetch = async (url, options) => {
      calls.push(url)
      assert.equal(options.headers['X-API-Key'], source.apiKey)
      assert.equal(options.headers['ngrok-skip-browser-warning'], 'true')
      assert.equal(options.signal, signal)
      assert.equal(options.redirect, 'error')
      if (url.endsWith('/scan-sessions')) return Response.json({ items: [specialSession] })
      if (url.endsWith('/scan-sessions/SCAN%2F1')) return Response.json(specialSession)
      if (url.endsWith('/scan-sessions/SCAN%2F1/images')) return Response.json([specialImage])
      if (url.endsWith('/scan-images/IMG%2F1')) return Response.json(specialImage)
      assert.fail(`Unexpected endpoint: ${url}`)
    }
    assert.equal((await temporaryRecognitionApi.sessions(source, signal))[0].id, specialSession.id)
    await temporaryRecognitionApi.session(source, specialSession.id, signal)
    await temporaryRecognitionApi.images(source, specialSession.id, signal)
    await temporaryRecognitionApi.image(source, specialSession.id, specialImage.id, signal)
    assert.equal(calls.length, 4)
    assert.ok(calls.every(url => !/shelves|verifications|order-check|observations/.test(url)))
    globalThis.fetch = async () => Response.json({ ...specialImage, id: 'OTHER' })
    await assert.rejects(temporaryRecognitionApi.image(source, specialSession.id, specialImage.id, signal), /이미지/)
  } finally { globalThis.fetch = original }
})
