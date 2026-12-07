import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fetchRecognitionImage, fetchRecognitionImageResource } from '../src/recognitionApi.ts'
import { imageDiagnostic, imageRequestInfo, imageResponseInfo, RecognitionImageError, safeImageUrl } from '../src/recognitionImageError.ts'

const source = { mode: 'http', baseUrl: 'https://ai.example.test', scenario: 'normal', apiKey: 'fixture-secret-only' }
const url = `${source.baseUrl}/scan-images/IMG-1/file`
const signal = () => new AbortController().signal

test('image HTTP errors retain actual status, safe request URL, content type and request ID', async () => {
  const original = globalThis.fetch
  try {
    for (const status of [401, 403, 404, 500, 503]) {
      globalThis.fetch = async () => new Response('server body', { status, headers: { 'Content-Type': 'application/json', 'X-Request-ID': 'request-123' } })
      await assert.rejects(fetchRecognitionImage(url, signal(), source), error => {
        assert.ok(error instanceof RecognitionImageError)
        assert.equal(error.diagnostic.code, `IMAGE_HTTP_${status}`)
        assert.equal(error.diagnostic.httpStatus, status)
        assert.equal(error.diagnostic.url, url)
        assert.equal(error.diagnostic.contentType, 'application/json')
        assert.equal(error.diagnostic.requestId, 'request-123')
        assert.equal(error.diagnostic.authSent, true)
        return true
      })
    }
  } finally { globalThis.fetch = original }
})

test('ngrok errors are distinguished from application 404s without including the response body', async () => {
  const original = globalThis.fetch
  try {
    globalThis.fetch = async () => new Response(source.apiKey, { status: 404, headers: { 'ngrok-error-code': 'ERR_NGROK_3200' } })
    await assert.rejects(fetchRecognitionImage(url, signal(), source), error => {
      assert.equal(error.diagnostic.serverCode, 'ERR_NGROK_3200')
      assert.match(error.message, /터널이 오프라인/)
      assert.ok(!JSON.stringify(error.diagnostic).includes(source.apiKey))
      return true
    })
  } finally { globalThis.fetch = original }
})

test('200 HTML warning pages have their own code and never count as image decoding success', async () => {
  const original = globalThis.fetch
  try {
    globalThis.fetch = async () => new Response('<html>warning</html>', { headers: { 'Content-Type': 'text/html' } })
    await assert.rejects(fetchRecognitionImage(url, signal(), source), error => {
      assert.equal(error.diagnostic.code, 'IMAGE_CONTENT_TYPE')
      assert.equal(error.diagnostic.httpStatus, 200)
      assert.equal(error.diagnostic.contentType, 'text/html')
      assert.ok(error.diagnostic.bytes > 0)
      return true
    })
  } finally { globalThis.fetch = original }
})

test('empty image responses are reported before attempting browser decoding', async () => {
  const original = globalThis.fetch
  try {
    globalThis.fetch = async () => new Response(null, { status: 204, headers: { 'Content-Type': 'image/png' } })
    await assert.rejects(fetchRecognitionImage(url, signal(), source), error => {
      assert.equal(error.diagnostic.code, 'IMAGE_EMPTY_FILE')
      assert.equal(error.diagnostic.httpStatus, 204)
      assert.equal(error.diagnostic.bytes, 0)
      return true
    })
  } finally { globalThis.fetch = original }
})

test('browser-hidden network errors do not invent HTTP codes or repeat sensitive exception messages', async () => {
  const original = globalThis.fetch
  try {
    globalThis.fetch = async () => { throw new TypeError(`Failed ${source.apiKey}`) }
    await assert.rejects(fetchRecognitionImage(url, signal(), source), error => {
      assert.equal(error.diagnostic.code, 'IMAGE_NETWORK_ERROR')
      assert.equal(error.diagnostic.httpStatus, null)
      assert.equal(error.diagnostic.phase, 'request')
      assert.ok(!JSON.stringify(error.diagnostic).includes(source.apiKey))
      return true
    })
  } finally { globalThis.fetch = original }
})

test('interrupted body reads preserve the known HTTP status, and user cancellation remains AbortError', async () => {
  const original = globalThis.fetch
  try {
    globalThis.fetch = async () => ({ ok: true, status: 200, headers: new Headers({ 'Content-Type': 'image/jpeg' }), blob: async () => { throw new TypeError('Connection lost') } })
    await assert.rejects(fetchRecognitionImage(url, signal(), source), error => {
      assert.equal(error.diagnostic.code, 'IMAGE_BODY_READ_ERROR')
      assert.equal(error.diagnostic.httpStatus, 200)
      return true
    })
    const controller = new AbortController()
    controller.abort()
    globalThis.fetch = async () => { controller.signal.throwIfAborted() }
    await assert.rejects(fetchRecognitionImage(url, controller.signal, source), { name: 'AbortError' })
  } finally { globalThis.fetch = original }
})

test('successful responses provide real metadata for later decode errors without assuming HTTP 200', async () => {
  const original = globalThis.fetch
  try {
    globalThis.fetch = async () => new Response('fixture', { status: 206, headers: { 'Content-Type': 'image/jpeg' } })
    const resource = await fetchRecognitionImageResource(url, signal(), source)
    assert.equal(resource.info.httpStatus, 206)
    assert.equal(resource.info.bytes, 7)
    const diagnostic = imageDiagnostic(resource.info, 'IMAGE_DECODE_ERROR', '파일 해석 실패', 'decode')
    assert.equal(diagnostic.code, 'IMAGE_DECODE_ERROR')
    assert.equal(diagnostic.httpStatus, 206)
    assert.equal(diagnostic.phase, 'decode')
  } finally { globalThis.fetch = original }
})

test('diagnostic URLs and headers omit credentials, query parameters and reflected API keys', () => {
  const unsafe = `https://user:password@ai.example.test/images/${source.apiKey}?api_key=${source.apiKey}#secret`
  const safe = safeImageUrl(unsafe, source.apiKey)
  assert.ok(!safe.includes(source.apiKey))
  assert.ok(!safe.includes('password'))
  assert.ok(!safe.includes('?'))
  assert.ok(!safe.includes('#'))
  const info = imageRequestInfo(unsafe, source)
  const response = new Response('', { headers: { 'X-Request-ID': source.apiKey, 'ngrok-error-code': source.apiKey } })
  const diagnostic = imageResponseInfo(info, response, source.apiKey)
  assert.equal(diagnostic.requestId, null)
  assert.equal(diagnostic.serverCode, null)
  assert.equal(imageRequestInfo('https://other.example.test/image', source).authSent, false)
})
