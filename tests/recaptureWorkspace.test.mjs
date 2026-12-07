import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

test('workspace exposes four review views with no images and only displays explicit round and final counts', async () => {
  const server = await createServer({ configFile: false, logLevel: 'silent', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' })
  try {
    const { default: Workspace } = await server.ssrLoadModule('/src/RecaptureWorkspace.tsx')
    const props = { source: { mode: 'http', baseUrl: 'https://ai.example.test', scenario: 'normal' }, scope: 'fixture', images: [], onSelectImage: () => {}, onAnalysis: () => {} }
    const empty = renderToStaticMarkup(createElement(Workspace, props, createElement('p', null, '사진 수신 대기')))
    for (const label of ['차수별 촬영 결과', '재촬영 대상 영역', '재촬영 전후 비교', '최종 통합 결과']) assert.ok(empty.includes(label))
    assert.ok(empty.includes('촬영 차수 정보 대기'))
    assert.ok(empty.includes('사진 수신 대기'))
    assert.ok(empty.includes('통합 결과 대기'))
    assert.ok(!empty.includes('>0권<'), 'missing count must not appear as zero')
    const image = { id: 'IMG-1', sessionId: 'SCAN-1', status: 'DONE', capturedAt: '2026-12-04T01:00:00Z', bookCount: 24 }
    const rounds = [{ id: 'ROUND-17', number: 17, imageIds: [image.id], bookCount: 26 }]
    const supplied = renderToStaticMarkup(createElement(Workspace, { ...props, images: [image], selectedImage: image, rounds, integrated: { status: 'completed', bookCount: 26, roundIds: ['ROUND-17'], books: [] } }, createElement('p', null, '촬영별 결과')))
    assert.ok(supplied.includes('17차 촬영'))
    assert.ok(supplied.includes('24권'))
    assert.ok(supplied.includes('26권'))
    assert.ok(!supplied.includes('50권'), 'per-capture counts must not be summed into final count')
    assert.ok(!supplied.includes('정상 검수 완료'))
  } finally { await server.close() }
})
