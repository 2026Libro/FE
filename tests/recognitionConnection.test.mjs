import assert from 'node:assert/strict'
import { test } from 'node:test'
import { connectionProblem, recognitionSource } from '../src/recognitionConnection.ts'
import { recognitionApi, fetchRecognitionImage } from '../src/recognitionApi.ts'

test('configured source always connects to HTTP and validates missing, invalid and insecure configuration', () => {
  const source = recognitionSource(' https://backend.example.com/ ')
  assert.equal(source.mode, 'http')
  assert.equal(source.baseUrl, 'https://backend.example.com')
  assert.equal(connectionProblem(source.baseUrl, 'https://libro.example'), undefined)
  assert.equal(connectionProblem('/api', 'https://libro.example'), undefined)
  for (const value of ['', 'backend.example.com', '//backend.example.com', 'https://user:password@backend.example.com', 'https://backend.example.com?token=test']) {
    assert.ok(connectionProblem(value, 'https://libro.example'))
  }
  assert.match(connectionProblem('http://backend.example.com', 'https://libro.example'), /HTTPS/)
  assert.equal(connectionProblem('http://localhost:8000', 'http://localhost:5173'), undefined)
})

test('backend failures explain status, connectivity and invalid JSON without substituting sample data', async () => {
  const original = globalThis.fetch
  const source = recognitionSource('https://backend.example.com')
  const signal = new AbortController().signal
  try {
    for (const [status, message] of [[401, /인증/], [403, /권한/], [404, /경로/], [429, /제한/], [503, /서버에서 오류/]]) {
      globalThis.fetch = async () => new Response('', { status })
      await assert.rejects(recognitionApi.shelves(source, signal), message)
    }
    globalThis.fetch = async () => { throw new TypeError('Failed to fetch') }
    await assert.rejects(recognitionApi.shelves(source, signal), /정확한 원인은 확인할 수 없습니다/)
    globalThis.fetch = async () => new Response('', { status: 404, headers: { 'ngrok-error-code': 'ERR_NGROK_3200' } })
    await assert.rejects(recognitionApi.shelves(source, signal), /터널이 오프라인/)
    globalThis.fetch = async () => new Response('<html>warning</html>')
    await assert.rejects(recognitionApi.shelves(source, signal), /JSON/)
  } finally { globalThis.fetch = original }
})

test('optional API key reaches JSON and same-origin images, never other hosts or redirects', async () => {
  const original = globalThis.fetch
  const source = { ...recognitionSource('https://ai.example.test'), apiKey: 'test-only-placeholder' }
  const signal = new AbortController().signal
  const calls = []
  try {
    globalThis.fetch = async (url, options) => {
      calls.push({ url, ...options })
      return url.endsWith('/shelves') ? Response.json([]) : new Response(new Blob(['fixture'], { type: 'image/png' }))
    }
    await recognitionApi.shelves(source, signal)
    await fetchRecognitionImage('https://ai.example.test/image', signal, source)
    await fetchRecognitionImage('https://images.example.test/image', signal, source)
    assert.equal(calls[0].headers['X-API-Key'], source.apiKey)
    assert.equal(calls[1].headers['X-API-Key'], source.apiKey)
    assert.equal(calls[2].headers['X-API-Key'], undefined)
    for (const call of calls) {
      assert.equal(call.headers['ngrok-skip-browser-warning'], 'true')
      assert.equal(call.redirect, 'error')
      assert.equal(call.signal, signal)
    }
  } finally { globalThis.fetch = original }
})
