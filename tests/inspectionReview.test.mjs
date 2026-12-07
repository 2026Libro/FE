import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { buildInspectionReview } from '../src/inspectionReview.ts'
import { parseCaptureOrder } from '../src/temporaryRecognitionApi.ts'

// Synthetic UI fixtures, not the team's real 22-book response.
const image = { id: 'IMG-1', sessionId: 'SCAN-1', slotId: 'SLOT-1', url: 'https://fixture.test/image.png', width: 1000, height: 600 }
const dimensions = { width: 1000, height: 600 }
const book = (index, score = 0.31) => ({ id: `A${index}`, title: `제목 후보 ${index}`, callNumber: '811.86', score, status: 'SUGGESTED', bbox: { x: index * 30, y: 20, width: 20, height: 200 } })
const order = (books, overrides = {}) => parseCaptureOrder({ scan_session_id: image.sessionId, slot_id: image.slotId, images: [{ image_ref: image.id, image_url: image.url, image_width: 1000, image_height: 600, books, ...overrides }] }, image.sessionId, image.slotId, 'https://fixture.test')
const observation = (candidate, status, id = `OBS-${candidate.id}`) => ({ observation_id: id, title: candidate.title, call_number: candidate.callNumber, status, bbox: Object.values(candidate.bbox) })

test('22 candidate regions remain visible when the server only returns one warning; FE applies no score threshold', () => {
  const books = Array.from({ length: 22 }, (_, index) => book(index, index === 0 ? 0.87 : index === 1 ? 0.99 : 0.31))
  const review = buildInspectionReview(books, order([observation(books[0], 'OUT_OF_PLACE')]), image, dimensions)
  assert.equal(review.entries.length, 22)
  assert.equal(review.unlinkedCount, 21)
  assert.deepEqual(review.summary, { normal: 0, warning: 1, unconfirmed: 0 })
  assert.ok(review.entries.filter(entry => entry.source === 'analysis').every(entry => entry.serverStatus === null))
  assert.equal(review.entries.find(entry => entry.sourceId === 'A1').serverStatus, null, 'high score alone does not mean normal')
  const lowScoreNormal = buildInspectionReview([books[2]], order([observation(books[2], 'IN_ORDER')]), image, dimensions)
  assert.equal(lowScoreNormal.summary.normal, 1, 'FE must preserve the server verdict regardless of score')
})

test('server unknown states and missing statuses stay unconfirmed and are counted separately from warnings', () => {
  const books = Array.from({ length: 5 }, (_, index) => book(index))
  const statuses = ['IN_ORDER', 'OUT_OF_ORDER', 'UNIDENTIFIED', null, 'FUTURE_STATUS']
  const review = buildInspectionReview(books, order(books.map((candidate, index) => observation(candidate, statuses[index]))), image, dimensions)
  assert.deepEqual(review.summary, { normal: 1, warning: 1, unconfirmed: 3 })
  assert.equal(review.unlinkedCount, 0)
  assert.equal(review.entries[4].serverStatus, 'FUTURE_STATUS', 'raw status remains available in detail')
})

test('no order result, foreign image, changed dimensions, missing boxes and ambiguous coordinates never hide analysis regions', () => {
  const candidate = book(0)
  for (const [response, size] of [
    [undefined, dimensions],
    [order([observation(candidate, 'IN_ORDER')], { image_ref: 'OTHER', image_url: 'https://fixture.test/other.png' }), dimensions],
    [order([observation(candidate, 'IN_ORDER')], { image_ref: 'OTHER', image_url: image.url }), dimensions],
    [order([observation(candidate, 'IN_ORDER')]), { width: 500, height: 300 }],
    [order([observation(candidate, 'IN_ORDER')]), undefined],
    [order([{ ...observation(candidate, 'IN_ORDER'), bbox: null }]), dimensions],
    [order([observation(candidate, 'IN_ORDER'), observation(candidate, 'IN_ORDER', 'OBS-duplicate-region')]), dimensions],
  ]) assert.equal(buildInspectionReview([candidate], response, image, size).unlinkedCount, 1)
  assert.equal(buildInspectionReview([candidate, { ...candidate, id: 'A-other' }], order([observation(candidate, 'IN_ORDER')]), image, dimensions).unlinkedCount, 2)
  const sharedId = buildInspectionReview([{ ...candidate, bbox: null }], order([observation(candidate, 'IN_ORDER', candidate.id)]), image, dimensions)
  assert.equal(sharedId.entries.length, 2, 'equal strings across ID namespaces do not establish a link')
  assert.equal(new Set(sharedId.entries.map(entry => entry.key)).size, 2)
})

test('inspection UI keeps unconfirmed books during errors and never declares all normal when warnings are zero', async () => {
  const server = await createServer({ configFile: false, logLevel: 'silent', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' })
  try {
    const { InspectionBookResults } = await server.ssrLoadModule('/src/RecognitionBookResults.tsx')
    const candidate = book(0)
    const review = buildInspectionReview([candidate], order([observation(candidate, null)]), image, dimensions)
    const render = (review, extra = {}) => renderToStaticMarkup(createElement(InspectionBookResults, { review, selected: review.entries[0], select: () => {}, loading: false, hasSlot: true, ...extra }))
    const html = render(review)
    for (const text of ['정상 0건', '경고 0건', '미확인 1건', '미확인이 남아 있습니다', '전체 정상으로 판단할 수 없습니다', '서버가 검수 판정을 제공하지 않았습니다', '#9CA3AF']) assert.ok(html.includes(text), text)
    const unlinked = buildInspectionReview([candidate], undefined, image, dimensions)
    for (const extra of [{}, { loading: true }, { error: 'fixture timeout' }, { hasSlot: false }]) {
      const result = render(unlinked, extra)
      for (const text of ['제목 후보 0', '판정 연결 미확인 분석 영역', '합산하지 않습니다', '청구기호 후보']) assert.ok(result.includes(text), text)
    }
    const unknown = buildInspectionReview([], order([observation(candidate, 'FUTURE_STATUS')]), image, dimensions)
    assert.ok(render(unknown).includes('FUTURE_STATUS'))
    const normal = buildInspectionReview([candidate], order([observation(candidate, 'IN_ORDER')]), image, dimensions)
    assert.ok(render(normal).includes('정상 1건'))
    assert.ok(!render(normal).includes('미확인이 남아 있습니다'))
  } finally { await server.close() }
})
