import { provisionalShelfLevels, zoneCodes, zoneLabel } from './shelfClassification.ts'
import { parseResult, parseSessions, parseShelves, parseHttpShelves, parseHttpShelf, parseHttpSessions, parseOrderCheck, parseObservation, type Detection, type RecognitionResult } from './recognition.ts'

export type Source = { mode: 'sample' | 'http'; baseUrl: string; scenario: 'normal' | 'empty' | 'error' | 'image-error' }
const shelves = zoneCodes.map(code => ({
  id: `${code}-01`, label: `${zoneLabel(code)} · ${code}-01 서가`,
  cells: Array.from({ length: provisionalShelfLevels }, (_, index) => ({
    id: String(index + 1), label: `${index + 1}단 · 칸 ${index + 1}${index === 0 ? ' (맨 아래)' : ''}`,
  })),
}))
export function sampleResult(sessionId: string): RecognitionResult {
  return { sessionId, image: { url: '/sample-spines.svg', width: 1200, height: 650 }, detections: [
    { id: 'spine-1', bbox: { x: 92, y: 239, width: 116, height: 266 }, status: 'success', ocr: { title: '도시를 읽는 시간', callNumber: '331.47 김25ㄷ', rawText: '도시를 읽는 시간\n김도윤\n331.47 김25ㄷ' }, match: { bookId: 'COPY-001', title: '도시를 읽는 시간', callNumber: '331.47 김25ㄷ' }, confidence: 0.962 },
    { id: 'spine-2', bbox: { x: 222, y: 203, width: 134, height: 302 }, status: 'uncertain', ocr: { title: '작은 도서관의 시…', callNumber: '026.?', rawText: '작은 도서관의 시…\n026.?' }, match: { bookId: 'COPY-002', title: '작은 도서관의 시작', callNumber: '026.6 이54ㅈ' }, confidence: 0.58 },
    { id: 'spine-3', bbox: { x: 359, y: 221, width: 105, height: 284 }, status: 'failed', ocr: { title: null, callNumber: null, rawText: null }, match: null, confidence: null },
    { id: 'spine-4', bbox: { x: 469, y: 171, width: 145, height: 334 }, status: 'success', ocr: { title: '숲의 언어', callNumber: null, rawText: '숲의 언어' }, match: { bookId: 'COPY-004', title: '숲의 언어', callNumber: '481.5 박56ㅅ' }, confidence: null },
  ] }
}
async function request(source: Source, path: string, signal: AbortSignal): Promise<unknown> {
  if (source.mode === 'sample') {
    await new Promise<void>((resolve, reject) => {
      if (signal.aborted) { reject(new DOMException('취소됨', 'AbortError')); return }
      const abort = () => { clearTimeout(timer); reject(new DOMException('취소됨', 'AbortError')) }
      const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve() }, 250)
      signal.addEventListener('abort', abort, { once: true })
    })
    if (source.scenario === 'error') throw new Error('샘플 API 오류입니다. 정상 시나리오로 전환하거나 다시 조회하세요.')
    if (path === '/shelves') return { items: source.scenario === 'empty' ? [] : shelves }
    if (path.startsWith('/scan-sessions?')) {
      const params = new URLSearchParams(path.split('?')[1])
      const prefix = `${params.get('shelfId')}-${params.get('cellId')}`
      return { items: [{ id: `${prefix}-002`, capturedAt: '2026-11-16T01:30:00Z', state: 'completed' }, { id: `${prefix}-001`, capturedAt: '2026-11-15T02:00:00Z', state: 'completed' }] }
    }
    const id = decodeURIComponent(path.split('/')[2]!)
    const result = sampleResult(id)
    if (id.endsWith('-001')) result.detections = []
    if (source.scenario === 'image-error') result.image!.url = '/missing-recognition-image.svg'
    return result
  }
  const base = source.baseUrl.trim().replace(/\/+$/, '')
  if (!/^https?:\/\//i.test(base) && !/^\/(?!\/)/.test(base)) throw new Error('API 기본 주소를 입력하세요. 예: /api 또는 https://서버주소/api')
  let response: Response
  try {
    response = await fetch(`${base}${path}`, { signal, headers: { Accept: 'application/json' }, cache: 'no-store' })
  } catch (error) {
    if (error instanceof TypeError) throw new Error('BE 서버에 연결하지 못했습니다. 서버 실행 여부, API 주소와 CORS 설정을 확인하세요.')
    throw error
  }
  if (!response.ok) throw new Error(`API 조회 실패 (HTTP ${response.status}). 서버 주소와 접근 권한을 확인하세요.`)
  try {
    return await response.json()
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error('서버 응답이 JSON 형식이 아닙니다. API 주소와 개발 서버의 프록시 설정을 확인하세요.')
    throw error
  }
}
export const recognitionApi = {
  shelves: async (source: Source, signal: AbortSignal) => source.mode === 'sample' ? parseShelves(await request(source, '/shelves', signal)) : parseHttpShelves(await request(source, '/shelves', signal)),
  shelf: async (source: Source, shelf: string, signal: AbortSignal) => parseHttpShelf(await request(source, `/shelves/${encodeURIComponent(shelf)}`, signal)),
  sessions: async (source: Source, shelf: string, cell: string, signal: AbortSignal) => source.mode === 'sample'
    ? parseSessions(await request(source, `/scan-sessions?${new URLSearchParams({ shelfId: shelf, cellId: cell })}`, signal))
    : parseHttpSessions(await request(source, `/scan-sessions?${new URLSearchParams({ shelf_id: shelf })}`, signal)),
  result: async (source: Source, session: string, signal: AbortSignal, slot?: string) => {
    if (source.mode === 'http') {
      if (!slot) throw new Error('조회할 칸 ID가 필요합니다.')
      const [order, verifications] = await Promise.all([
        request(source, `/scan-sessions/${encodeURIComponent(session)}/slots/${encodeURIComponent(slot)}/order-check`, signal),
        request(source, `/verifications?${new URLSearchParams({ scan_session_id: session, slot_id: slot, latest_only: 'true', limit: '100' })}`, signal),
      ])
      const result = parseOrderCheck(order, verifications, session, slot)
      for (const image of result.images ?? []) image.url = new URL(image.url, new URL(source.baseUrl, globalThis.location?.origin ?? 'http://localhost')).href
      return result
    }
    const result = parseResult(await request(source, `/scan-sessions/${encodeURIComponent(session)}/recognition-results`, signal))
    if (result.sessionId !== session) throw new Error('요청한 세션과 응답 세션이 일치하지 않습니다.')
    return result
  },
  observation: async (source: Source, session: string, slot: string, detection: Detection, signal: AbortSignal) => source.mode === 'sample' ? detection
    : parseObservation(await request(source, `/observations/${encodeURIComponent(detection.id)}`, signal), detection, session, slot),
}
