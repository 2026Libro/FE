import { request, type Source } from './recognitionApi.ts'
import { parseOrderCheck, type RecognitionResult } from './recognition.ts'

export type CaptureSession = { id: string; shelfId: string | null; robotId: string | null; status: string; startedAt: string; finishedAt: string | null }
export type CaptureImage = {
  id: string; sessionId: string; slotId: string | null; width: number; height: number;
  capturedAt: string; receivedAt: string | null; status: 'PENDING' | 'PROCESSING' | 'DONE' | 'FAILED';
  error: string | null; bookCount: number | null; completedAt: string | null; url: string;
}
export type AnalysisBook = {
  id: string; order: number | null; title: string | null; callNumber: string | null; bookCopyId: string | null;
  status: string; holdingConfirmed: boolean; score: number | null;
  bbox: { x: number; y: number; width: number; height: number } | null;
}
export type CaptureAnalysis = {
  imageId: string; sessionId: string; slotId: string | null; status: CaptureImage['status']; error: string | null;
  result: { width: number; height: number; bookCount: number | null; books: AnalysisBook[] } | null;
}
export type CaptureOrder = {
  result: RecognitionResult;
  references: (string | null)[];
  sequences: Record<string, string | null>;
  outOfOrderCount: number | null; outOfPlaceCount: number | null;
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('AI 서버 응답 객체 형식이 올바르지 않습니다.')
  return value as Record<string, unknown>
}
function text(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error('AI 서버 응답의 필수 문자열이 누락되었습니다.')
  return value
}
function optionalText(value: unknown): string | null { return value == null ? null : text(value) }
function date(value: unknown): string {
  const result = text(value)
  if (!Number.isFinite(Date.parse(result))) throw new Error('AI 서버 응답의 시각 형식이 올바르지 않습니다.')
  return result
}
function optionalDate(value: unknown): string | null { return value == null ? null : date(value) }
function count(value: unknown, fallback: number | null): number | null {
  if (value == null) return fallback
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) throw new Error('AI 서버 응답의 개수 또는 이미지 크기가 올바르지 않습니다.')
  return value
}
function unique<T extends { id: string }>(items: T[]): T[] {
  if (new Set(items.map(item => item.id)).size !== items.length) throw new Error('AI 서버 응답에 중복 ID가 있습니다.')
  return items
}
export function parseCaptureAnalysis(value: unknown, image: CaptureImage): CaptureAnalysis {
  const item = object(value)
  if (item.image_id !== image.id || item.scan_session_id !== image.sessionId || (item.slot_id ?? null) !== image.slotId) throw new Error('선택한 이미지·세션·칸과 분석 응답이 일치하지 않습니다.')
  const status = text(item.ocr_status)
  if (!['PENDING', 'PROCESSING', 'DONE', 'FAILED'].includes(status)) throw new Error('AI 분석 상태 형식이 올바르지 않습니다.')
  let result: CaptureAnalysis['result'] = null
  if (item.result != null) {
    const data = object(item.result)
    if (data.image_ref != null && data.image_ref !== image.id) throw new Error('분석 결과의 이미지 참조가 일치하지 않습니다.')
    if (!Array.isArray(data.books)) throw new Error('AI 책등 분석 목록 형식이 올바르지 않습니다.')
    const books = unique(data.books.map(value => {
      const book = object(value)
      let bbox: AnalysisBook['bbox'] = null
      if ((book.bbox_format == null || book.bbox_format === 'xywh') && Array.isArray(book.bbox) && book.bbox.length === 4 && book.bbox.every(value => typeof value === 'number' && Number.isFinite(value))) {
        const [x, y, width, height] = book.bbox as number[]
        if (x >= 0 && y >= 0 && width > 0 && height > 0) bbox = { x, y, width, height }
      }
      if (book.score != null && (typeof book.score !== 'number' || !Number.isFinite(book.score))) throw new Error('후보 순위 점수 형식이 올바르지 않습니다.')
      return { id: text(book.anchor_id), order: count(book.order, null), title: optionalText(book.title_candidate), callNumber: optionalText(book.call_number_candidate), bookCopyId: optionalText(book.book_copy_id), status: text(book.identification_status), holdingConfirmed: book.holding_confirmed === true, score: book.score == null ? null : book.score as number, bbox }
    }))
    result = { width: count(data.image_width, 0)!, height: count(data.image_height, 0)!, bookCount: count(data.book_count, null), books }
  }
  return { imageId: image.id, sessionId: image.sessionId, slotId: image.slotId, status: status as CaptureImage['status'], error: optionalText(item.ocr_error), result }
}
export function parseCaptureOrder(value: unknown, sessionId: string, slotId: string, baseUrl: string): CaptureOrder {
  const item = object(value)
  const result = parseOrderCheck(value, { items: [] }, sessionId, slotId)
  const references: (string | null)[] = []
  const sequences: Record<string, string | null> = Object.create(null)
  for (const value of item.images as unknown[]) {
    const image = object(value)
    references.push(optionalText(image.image_ref))
    for (const value of image.books as unknown[]) {
      const book = object(value)
      sequences[text(book.observation_id)] = optionalText(book.status)
    }
  }
  for (const image of result.images ?? []) image.url = new URL(image.url, new URL(baseUrl, globalThis.location?.origin ?? 'http://localhost')).href
  return { result, references, sequences, outOfOrderCount: count(item.out_of_order_count, null), outOfPlaceCount: count(item.out_of_place_count, null) }
}
export function orderImageForCapture(order: CaptureOrder, image: CaptureImage) {
  const matches = order.result.images?.filter(item => {
    const reference = order.references[Number(item.id)]
    return reference != null ? reference === image.id : item.url === image.url
  }) ?? []
  // Never put a different capture's boxes or placement results on this image.
  return matches.length === 1 ? matches[0] : undefined
}
export function orderForImage(order: CaptureOrder, image: CaptureImage) {
  const match = orderImageForCapture(order, image)
  return match ? order.result.detections.filter(item => item.imageId === match.id) : []
}
export function parseCaptureSession(value: unknown): CaptureSession {
  const item = object(value)
  return { id: text(item.id), shelfId: optionalText(item.shelf_id), robotId: optionalText(item.robot_id), status: text(item.status), startedAt: date(item.started_at), finishedAt: optionalDate(item.finished_at) }
}
export function parseCaptureSessions(value: unknown): CaptureSession[] {
  const items = Array.isArray(value) ? value : object(value).items
  if (!Array.isArray(items)) throw new Error('AI 촬영 세션 목록 형식이 올바르지 않습니다.')
  return unique(items.map(parseCaptureSession)).sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
}
export function parseCaptureImage(value: unknown, sessionId: string, baseUrl: string): CaptureImage {
  const item = object(value)
  if (item.scan_session_id !== sessionId) throw new Error('선택한 세션과 이미지의 세션이 일치하지 않습니다.')
  const status = text(item.ocr_status)
  if (!['PENDING', 'PROCESSING', 'DONE', 'FAILED'].includes(status)) throw new Error('AI 분석 상태 형식이 올바르지 않습니다.')
  const path = text(item.image_url)
  if (!/^https?:\/\//i.test(path) && !/^\/(?!\/)/.test(path)) throw new Error('촬영 이미지 URL 형식이 올바르지 않습니다.')
  const url = new URL(path, new URL(baseUrl, globalThis.location?.origin ?? 'http://localhost'))
  if (url.username || url.password) throw new Error('촬영 이미지 URL 형식이 올바르지 않습니다.')
  return {
    id: text(item.id), sessionId, slotId: optionalText(item.slot_id), width: count(item.image_width, 0)!, height: count(item.image_height, 0)!,
    capturedAt: date(item.captured_at), receivedAt: optionalDate(item.received_at), status: status as CaptureImage['status'],
    error: optionalText(item.ocr_error), bookCount: count(item.book_count, null), completedAt: optionalDate(item.ocr_completed_at), url: url.href,
  }
}
export function parseCaptureImages(value: unknown, sessionId: string, baseUrl: string): CaptureImage[] {
  if (!Array.isArray(value)) throw new Error('AI 촬영 이미지 목록 형식이 올바르지 않습니다.')
  return unique(value.map(item => parseCaptureImage(item, sessionId, baseUrl))).sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt))
}
export const temporaryRecognitionApi = {
  analysis: async (source: Source, image: CaptureImage, signal: AbortSignal) => parseCaptureAnalysis(await request(source, `/scan-images/${encodeURIComponent(image.id)}/analysis`, signal), image),
  order: async (source: Source, sessionId: string, slotId: string, signal: AbortSignal) => parseCaptureOrder(await request(source, `/scan-sessions/${encodeURIComponent(sessionId)}/slots/${encodeURIComponent(slotId)}/order-check`, signal), sessionId, slotId, source.baseUrl),
  sessions: async (source: Source, signal: AbortSignal) => parseCaptureSessions(await request(source, '/scan-sessions', signal)),
  session: async (source: Source, id: string, signal: AbortSignal) => {
    const result = parseCaptureSession(await request(source, `/scan-sessions/${encodeURIComponent(id)}`, signal))
    if (result.id !== id) throw new Error('선택한 세션과 상세 응답이 일치하지 않습니다.')
    return result
  },
  images: async (source: Source, sessionId: string, signal: AbortSignal) => parseCaptureImages(await request(source, `/scan-sessions/${encodeURIComponent(sessionId)}/images`, signal), sessionId, source.baseUrl),
  image: async (source: Source, sessionId: string, id: string, signal: AbortSignal) => {
    const result = parseCaptureImage(await request(source, `/scan-images/${encodeURIComponent(id)}`, signal), sessionId, source.baseUrl)
    if (result.id !== id) throw new Error('선택한 이미지와 상세 응답이 일치하지 않습니다.')
    return result
  },
}
