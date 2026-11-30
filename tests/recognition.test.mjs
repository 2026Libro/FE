import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boxPercent, confidenceLabel, parseResult, parseShelves, parseSessions } from '../src/recognition.ts'
import { recognitionApi, sampleResult } from '../src/recognitionApi.ts'

test('missing confidence is distinct from a genuine zero score', () => {
  assert.equal(confidenceLabel(null), '제공되지 않음')
  assert.equal(confidenceLabel(undefined), '제공되지 않음')
  assert.equal(confidenceLabel(NaN), '제공되지 않음')
  assert.equal(confidenceLabel(0), '0.0%')
  assert.equal(confidenceLabel(0.962), '96.2%')
})
test('boxes scale from original coordinates and reject invalid/outside coordinates', () => {
  const image = { url: '/image.png', width: 1200, height: 600 }
  assert.deepEqual(boxPercent({ x: 120, y: 60, width: 240, height: 300 }, image), { left: '10%', top: '10%', width: '20%', height: '50%' })
  for (const box of [null, { x: -1, y: 0, width: 10, height: 10 }, { x: 1190, y: 0, width: 20, height: 10 }, { x: 0, y: 0, width: 0, height: 10 }]) assert.equal(boxPercent(box, image), null)
})
test('OCR and matched catalog data remain separate, missing data stays missing', () => {
  const result = parseResult(sampleResult('test'))
  assert.notEqual(result.detections[1].ocr.title, result.detections[1].match.title)
  assert.equal(result.detections[2].match, null)
  assert.equal(result.detections[2].confidence, null)
  assert.equal(result.detections[3].ocr.callNumber, null)
  assert.equal(result.detections[3].status, 'success')
})
test('invalid API data is reported, never cast silently into usable results', () => {
  assert.throws(() => parseShelves({ items: [{}] }))
  assert.throws(() => parseSessions({ items: [{ id: '1', capturedAt: 'invalid', state: 'completed' }] }))
  const result = sampleResult('test')
  result.detections[0].status = 'misplaced'
  assert.throws(() => parseResult(result))
  result.detections[0].status = 'success'
  result.detections[0].confidence = 96
  assert.throws(() => parseResult(result))
  result.detections[0].confidence = null
  result.detections[0].bbox.x = -1
  assert.equal(parseResult(result).detections[0].bbox, null)
  result.image.url = 'javascript:alert(1)'
  assert.throws(() => parseResult(result))
})
test('sample queries respect shelf/cell and support empty results and cancellation', async () => {
  const source = { mode: 'sample', baseUrl: '', scenario: 'normal' }
  const controller = new AbortController()
  const shelves = await recognitionApi.shelves(source, controller.signal)
  assert.deepEqual(shelves.map(shelf => shelf.id), ['000', '100', '200', '300', '400', '500', '600', '700', '800', '900'].map(code => `${code}-01`))
  for (const shelf of shelves) {
    assert.deepEqual(shelf.cells.map(cell => cell.id), ['1', '2', '3', '4', '5'])
    assert.match(shelf.cells[0].label, /1단.*맨 아래/)
    assert.match(shelf.cells[4].label, /5단/)
  }
  const topSessions = await recognitionApi.sessions(source, '000-01', '5', controller.signal)
  assert.ok(topSessions.every(session => session.id.startsWith('000-01-5-')))
  const sessions = await recognitionApi.sessions(source, '000-01', '1', controller.signal)
  assert.ok(sessions.every(session => session.id.startsWith('000-01-1-')))
  assert.equal((await recognitionApi.result(source, sessions[1].id, controller.signal)).detections.length, 0)
  const pending = recognitionApi.shelves(source, controller.signal)
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
})
test('HTTP sends encoded scope, propagates abort signal and handles HTTP/session errors', async () => {
  const original = globalThis.fetch
  const source = { mode: 'http', baseUrl: 'https://be.example/api/', scenario: 'normal' }
  const controller = new AbortController()
  try {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, 'https://be.example/api/scan-sessions?shelf_id=A%2F03')
      assert.equal(options.signal, controller.signal)
      assert.equal(options.cache, 'no-store')
      return new Response(JSON.stringify({ items: [] }))
    }
    assert.deepEqual(await recognitionApi.sessions(source, 'A/03', '1&2', controller.signal), [])
    globalThis.fetch = async () => new Response('', { status: 503 })
    await assert.rejects(recognitionApi.shelves(source, controller.signal), /503/)
    globalThis.fetch = async () => { throw new TypeError('Failed to fetch') }
    await assert.rejects(recognitionApi.shelves(source, controller.signal), /서버에 연결하지 못했습니다/)
    globalThis.fetch = async () => new Response('<!doctype html><title>Vite fallback</title>')
    await assert.rejects(recognitionApi.shelves(source, controller.signal), /JSON 형식이 아닙니다/)
    globalThis.fetch = async () => { throw new DOMException('Aborted', 'AbortError') }
    await assert.rejects(recognitionApi.shelves(source, controller.signal), { name: 'AbortError' })
    globalThis.fetch = async () => new Response(JSON.stringify({ scan_session_id: 'wrong-session', slot_id: 'slot', images: [] }))
    await assert.rejects(recognitionApi.result(source, 'expected', controller.signal, 'slot'), /세션/)
  } finally { globalThis.fetch = original }
})
