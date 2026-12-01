import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { recognitionApi } from '../src/recognitionApi.ts'
import { boxPercent } from '../src/recognition.ts'

const baseUrl = process.env.RECOGNITION_API_URL
if (!baseUrl) throw new Error('RECOGNITION_API_URL에 테스트 백엔드 주소를 설정하세요.')
const source = { mode: 'http', baseUrl, scenario: 'normal' }
const report = { baseUrl: source.baseUrl, checkedAt: new Date().toISOString(), cases: [] }
const shelves = await recognitionApi.shelves(source, AbortSignal.timeout(15000))
for (const [shelfId, sessionId, slotId, count] of [
  ['F-01', 'SCAN-20261123052517-eacaec', 'F-01-01', 11],
  ['F-01', 'SCAN-20261123052517-eacaec', 'F-01-02', 8],
  ['R-01', 'SCAN-20261123053105-6eda84', 'R-01-01', 21],
]) {
  assert.ok(shelves.some(item => item.id === shelfId))
  const signal = AbortSignal.timeout(45000)
  const shelf = await recognitionApi.shelf(source, shelfId, signal)
  assert.ok(shelf.cells.some(item => item.id === slotId))
  const sessions = await recognitionApi.sessions(source, shelfId, slotId, signal)
  assert.ok(sessions.some(item => item.id === sessionId))
  const result = await recognitionApi.result(source, sessionId, signal, slotId)
  assert.equal(result.detections.length, count)
  let details = 0, fragments = 0
  for (const detection of result.detections) {
    const detail = await recognitionApi.observation(source, sessionId, slotId, detection, signal)
    assert.ok(detail.ocr.title || detail.ocr.callNumber || detail.ocr.rawText || detail.fragments?.length)
    fragments += detail.fragments?.length || 0
    details++
  }
  const images = []
  for (const image of result.images) {
    const response = await fetch(image.url, { signal, headers: { Origin: 'http://localhost:5173' } })
    if (shelfId === 'R-01') assert.equal(response.status, 404)
    else {
      assert.equal(response.status, 200)
      assert.match(response.headers.get('content-type'), /image\/svg\+xml/)
      const svg = await response.text()
      assert.match(svg, /width="1600"/)
      assert.match(svg, /height="1000"/)
      for (const detection of result.detections.filter(item => item.imageId === image.id)) assert.ok(boxPercent(detection.bbox, image))
    }
    images.push({ status: response.status, width: image.width, height: image.height })
  }
  const again = await recognitionApi.result(source, sessionId, signal, slotId)
  assert.deepEqual(again.detections.map(item => item.id), result.detections.map(item => item.id))
  const cors = await fetch(`${source.baseUrl}/shelves/${shelfId}`, { signal, headers: { Origin: 'http://localhost:5173' } })
  assert.equal(cors.headers.get('access-control-allow-origin'), 'http://localhost:5173')
  const item = { shelfId, sessionId, slotId, rows: count, details, fragments, images, inferred: result.detections.filter(item => item.inferred).length, nullBboxes: result.detections.filter(item => !item.bbox).length, repeatedQuery: 'passed', cors: 'passed' }
  report.cases.push(item)
  console.log(JSON.stringify(item))
}
mkdirSync(new URL('../outputs/recognition/', import.meta.url), { recursive: true })
writeFileSync(new URL('../outputs/recognition/live-verification.json', import.meta.url), JSON.stringify(report, null, 2))
