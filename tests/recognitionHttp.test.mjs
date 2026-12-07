import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parseHttpShelf, parseHttpShelves, parseHttpSessions, parseOrderCheck, parseObservation, boxPercent, identificationLabel, badgeLabel } from '../src/recognition.ts'
import { fetchRecognitionImage, recognitionApi } from '../src/recognitionApi.ts'

const fixture = name => JSON.parse(readFileSync(new URL(`./fixtures/recognition/${name}.json`, import.meta.url)))
const fSession = 'SCAN-20261123052517-eacaec'
const rSession = 'SCAN-20261123053105-6eda84'
const source = { mode: 'http', baseUrl: 'http://recognition.test:8000', scenario: 'normal' }

test('HTTP shelves use slots from shelf detail, and sessions use server status/time', () => {
  const shelf = { id: 'F-01', name: null, slots: [{ id: 'F-01-02', position: 2 }] }
  assert.equal(parseHttpShelf(shelf).cells[0].id, 'F-01-02')
  assert.equal(parseHttpShelves([shelf])[0].id, 'F-01')
  const session = { id: 'SCAN-1', status: 'INCOMPLETE', started_at: '2026-11-23T05:25:17Z' }
  assert.equal(parseHttpSessions({ items: [session] })[0].state, 'incomplete')
  assert.throws(() => parseHttpSessions({ items: [{ ...session, status: 'NORMAL' }] }))
  assert.throws(() => parseHttpShelf({ ...shelf, slots: [shelf.slots[0], shelf.slots[0]] }))
})

test('multiple images retain their own xywh boxes, verification joins by observation ID, never array order or copy ID', () => {
  const order = fixture('f1-order'), verifications = fixture('f1-verifications')
  const result = parseOrderCheck(order, verifications, fSession, 'F-01-01')
  assert.equal(result.images.length, 2)
  assert.equal(result.detections.length, 11)
  assert.deepEqual(result.detections[0].bbox, { x: 60, y: 171, width: 169, height: 789 })
  assert.equal(result.detections[0].imageId, '0')
  assert.equal(result.detections[6].imageId, '1')
  assert.equal(result.detections[0].identificationStatus, 'IDENTIFIED')
  assert.equal(result.detections[6].badge, 'LOCATION_UNDETERMINED')
  assert.equal(result.detections[6].status, 'uncertain')
  assert.match(identificationLabel(result.detections[6]), /CANDIDATE_ONLY/)
  assert.match(badgeLabel(result.detections[6].badge), /LOCATION_UNDETERMINED/)
  assert.deepEqual(boxPercent(result.detections[0].bbox, result.images[0]), { left: '3.75%', top: '17.1%', width: '10.5625%', height: '78.9%' })
  assert.equal(result.detections[0].ocr.title, null)
  const detail = parseObservation(fixture('f1-observation'), result.detections[0], fSession, 'F-01-01')
  assert.equal(detail.ocr.title, '화요일의 키스')
  assert.notEqual(detail.ocr.title, detail.match.title)
  assert.equal(detail.confidence, 0.99)
  assert.equal(detail.candidates[0].bookId, 'EM0211328')
})

test('image URL with missing dimensions and null bbox still yields all 21 OCR rows and inferred details', () => {
  const result = parseOrderCheck(fixture('r1-order'), fixture('r1-verifications'), rSession, 'R-01-01')
  assert.equal(result.detections.length, 21)
  assert.ok(result.detections.every(item => item.bbox === null))
  assert.equal(result.images[0].width, 0)
  assert.equal(result.images[0].height, 0)
  assert.ok(result.images[0].url.endsWith('/image'))
  assert.equal(result.detections[0].inferred, true)
  const detail = parseObservation(fixture('r1-observation'), result.detections[0], rSession, 'R-01-01')
  assert.equal(detail.ocr.title, null)
  assert.equal(detail.ocr.callNumber, null)
  assert.match(detail.ocr.rawText, /한국/)
  assert.equal(detail.confidence, 0)
  assert.equal(detail.inferred, true)
  assert.ok(detail.fragments.length > 0)
  assert.equal(detail.match, null)
  const noImage = fixture('r1-order')
  noImage.images[0].image_url = null
  const missing = parseOrderCheck(noImage, fixture('r1-verifications'), rSession, 'R-01-01')
  assert.equal(missing.images.length, 0)
  assert.equal(missing.detections.length, 21)
})

test('scope mismatches, duplicate observations and invalid scores are rejected; missing verification stays unknown', () => {
  const order = fixture('f1-order'), verifications = fixture('f1-verifications')
  assert.throws(() => parseOrderCheck(order, verifications, fSession, 'F-01-02'))
  const result = parseOrderCheck(order, { items: [] }, fSession, 'F-01-01')
  assert.equal(result.detections[0].status, 'unknown')
  assert.equal(result.detections[0].badge, null)
  order.images[1].books[0].observation_id = order.images[0].books[0].observation_id
  assert.throws(() => parseOrderCheck(order, verifications, fSession, 'F-01-01'))
  const detail = fixture('f1-observation')
  assert.throws(() => parseObservation(detail, result.detections[1], fSession, 'F-01-01'))
  detail.identification_confidence = 99
  assert.throws(() => parseObservation(detail, result.detections[0], fSession, 'F-01-01'))
})

test('HTTP uses actual endpoints, encodes IDs, resolves API image origin, reloads same scope and tolerates image 404', async () => {
  const originalFetch = globalThis.fetch, calls = []
  const controller = new AbortController()
  try {
    globalThis.fetch = async (url, options) => {
      calls.push(url)
      assert.equal(options.signal, controller.signal)
      assert.equal(options.headers.Authorization, undefined)
      assert.equal(options.headers['ngrok-skip-browser-warning'], 'true')
      assert.equal(options.cache, 'no-store')
      if (url.endsWith('/shelves/F%2F01')) return Response.json({ id: 'F/01', slots: [] })
      if (url.includes('/observations/')) {
        assert.ok(!url.endsWith('/image'), 'JSON queries must never depend on image loading')
        return Response.json(fixture('r1-observation'))
      }
      if (url.includes('/verifications?')) {
        const params = new URL(url).searchParams
        assert.equal(params.get('scan_session_id'), rSession)
        assert.equal(params.get('slot_id'), 'R-01-01')
        assert.equal(params.get('latest_only'), 'true')
        assert.equal(params.get('limit'), '100')
        return Response.json(fixture('r1-verifications'))
      }
      assert.ok(url.endsWith(`/scan-sessions/${rSession}/slots/R-01-01/order-check`))
      return Response.json(fixture('r1-order'))
    }
    assert.equal((await recognitionApi.shelf(source, 'F/01', controller.signal)).id, 'F/01')
    const result = await recognitionApi.result(source, rSession, controller.signal, 'R-01-01')
    assert.ok(result.images[0].url.startsWith(`${source.baseUrl}/observations/`))
    assert.equal(result.detections.length, 21)
    const detail = await recognitionApi.observation(source, rSession, 'R-01-01', result.detections[0], controller.signal)
    assert.ok(detail.ocr.rawText)
    await recognitionApi.result(source, rSession, controller.signal, 'R-01-01')
    assert.equal(calls.filter(url => url.endsWith('/order-check')).length, 2)
    assert.equal(calls.filter(url => url.includes('/verifications?')).length, 2)
  } finally { globalThis.fetch = originalFetch }
})

test('image fetch bypasses ngrok, preserves cancellation and rejects errors and warning pages', async () => {
  const originalFetch = globalThis.fetch
  const controller = new AbortController()
  try {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, 'https://recognition.test/image')
      assert.equal(options.signal, controller.signal)
      assert.equal(options.headers['ngrok-skip-browser-warning'], 'true')
      assert.equal(options.headers.Accept, 'image/*')
      return new Response(new Blob(['image data'], { type: 'image/png' }))
    }
    const blob = await fetchRecognitionImage('https://recognition.test/image', controller.signal)
    assert.equal(blob.type, 'image/png')
    assert.equal(await blob.text(), 'image data')
    globalThis.fetch = async () => new Response('not found', { status: 404 })
    await assert.rejects(fetchRecognitionImage('/image', controller.signal), /HTTP 404/)
    globalThis.fetch = async () => new Response('<html>ngrok warning</html>', { headers: { 'Content-Type': 'text/html' } })
    await assert.rejects(fetchRecognitionImage('/image', controller.signal), /이미지 형식/)
    globalThis.fetch = async (_url, { signal }) => { signal.throwIfAborted() }
    controller.abort()
    await assert.rejects(fetchRecognitionImage('/image', controller.signal), { name: 'AbortError' })
  } finally { globalThis.fetch = originalFetch }
})

test('second slot is independent from first slot and retains fragment-only OCR', () => {
  const first = parseOrderCheck(fixture('f1-order'), fixture('f1-verifications'), fSession, 'F-01-01')
  const second = parseOrderCheck(fixture('f2-order'), fixture('f2-verifications'), fSession, 'F-01-02')
  assert.equal(second.detections.length, 8)
  assert.equal(second.images.length, 1)
  assert.ok(second.detections.every(item => !first.detections.some(previous => previous.id === item.id)))
  const detail = parseObservation(fixture('f2-observation'), second.detections[0], fSession, 'F-01-02')
  assert.equal(detail.ocr.title, null)
  assert.ok(detail.fragments.length)
  assert.ok(detail.match.title)
})
