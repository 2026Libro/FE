export type RecognitionStatus = 'success' | 'uncertain' | 'failed' | 'unknown'
export type Shelf = { id: string; label: string; cells: { id: string; label: string }[] }
export type Session = { id: string; capturedAt: string; state: 'processing' | 'completed' | 'failed' | 'incomplete' }
export type Detection = {
  id: string
  bbox: { x: number; y: number; width: number; height: number } | null
  status: RecognitionStatus
  ocr: { title: string | null; callNumber: string | null; rawText: string | null }
  match: { bookId: string; title: string; callNumber: string | null } | null
  confidence: number | null
  imageId?: string
  catalogTitle?: string | null
  catalogCallNumber?: string | null
  identificationStatus?: string | null
  badge?: string | null
  inferred?: boolean
  fragments?: string[]
  candidates?: { bookId: string; score: number }[]
  matchMethod?: string | null
}
export type RecognitionResult = {
  sessionId: string
  image: { url: string; width: number; height: number } | null
  detections: Detection[]
  images?: { id: string; url: string; width: number; height: number }[]
}
export const statusLabels: Record<RecognitionStatus, string> = { success: '인식 성공', uncertain: '불확실', failed: '인식 실패', unknown: '인식 상태 미제공' }
const identificationLabels: Record<string, string> = { IDENTIFIED: '식별 완료', CANDIDATE_ONLY: '후보만 있음', UNCERTAIN: '불확실', UNREGISTERED: '미등록', FAILED: '인식 실패' }
export const identificationStatusLabel = (status: string) => identificationLabels[status] ?? (status === 'unknown' ? '인식 상태 미제공' : status)
const badgeLabels: Record<string, string> = { NORMAL: '정상', MISPLACED_CONFIRMED: '오배가 확정', MISPLACED_SUSPECTED: '오배가 의심', OUT_OF_PLACE: '위치 이탈', NOT_OBSERVED: '미관측', RECOGNITION_ISSUE: '인식 문제', OUT_OF_ORDER: '순서 오류', LOCATION_UNDETERMINED: '위치 미확정', SCAN_INCOMPLETE: '스캔 미완료' }
export const identificationLabel = (item: Detection) => item.identificationStatus ? `${identificationLabels[item.identificationStatus] ?? item.identificationStatus} (${item.identificationStatus})` : statusLabels[item.status]
export const badgeLabel = (badge: string | null | undefined) => badge ? `${badgeLabels[badge] ?? badge} (${badge})` : '제공되지 않음'
export function confidenceLabel(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1 ? `${(value * 100).toFixed(1)}%` : '제공되지 않음'
}
export function boxPercent(box: Detection['bbox'], image: RecognitionResult['image']) {
  if (!box || !image || ![box.x, box.y, box.width, box.height, image.width, image.height].every(Number.isFinite) || image.width <= 0 || image.height <= 0 || box.x < 0 || box.y < 0 || box.width <= 0 || box.height <= 0 || box.x + box.width > image.width || box.y + box.height > image.height) return null
  return { left: `${box.x / image.width * 100}%`, top: `${box.y / image.height * 100}%`, width: `${box.width / image.width * 100}%`, height: `${box.height / image.height * 100}%` }
}
// Runtime validation is required: TypeScript types do not validate HTTP JSON.
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('API 응답 객체 형식이 올바르지 않습니다.')
  return value as Record<string, unknown>
}
function text(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error('API 응답 필수 문자열이 누락되었습니다.')
  return value
}
function optionalText(value: unknown): string | null {
  return value == null ? null : typeof value === 'string' ? value : text(value)
}
function number(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('API 응답 숫자 형식이 올바르지 않습니다.')
  return value
}
function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error('API 응답 목록 형식이 올바르지 않습니다.')
  return value
}
function unique<T extends { id: string }>(values: T[]): T[] {
  if (new Set(values.map(value => value.id)).size !== values.length) throw new Error('API 응답에 중복 ID가 있습니다.')
  return values
}
export function parseShelves(value: unknown): Shelf[] {
  return unique(list(record(value).items).map(item => {
    const shelf = record(item)
    return { id: text(shelf.id), label: text(shelf.label), cells: unique(list(shelf.cells).map(item => { const cell = record(item); return { id: text(cell.id), label: text(cell.label) } })) }
  }))
}
export function parseSessions(value: unknown): Session[] {
  return unique(list(record(value).items).map(item => {
    const session = record(item)
    const capturedAt = text(session.capturedAt)
    if (!Number.isFinite(Date.parse(capturedAt)) || !['processing', 'completed', 'failed'].includes(String(session.state))) throw new Error('스캔 세션 응답 형식이 올바르지 않습니다.')
    return { id: text(session.id), capturedAt, state: session.state as Session['state'] }
  }))
}
export function parseResult(value: unknown): RecognitionResult {
  const result = record(value)
  let image: RecognitionResult['image'] = null
  if (result.image != null) {
    const source = record(result.image)
    const url = text(source.url)
    if (!/^https?:\/\//i.test(url) && !/^\/(?!\/)/.test(url)) throw new Error('이미지 URL은 HTTP(S) 또는 /로 시작하는 경로여야 합니다.')
    image = { url, width: number(source.width), height: number(source.height) }
    if (image.width <= 0 || image.height <= 0) throw new Error('원본 이미지 크기가 올바르지 않습니다.')
  }
  const detections = unique(list(result.detections).map(item => {
    const detection = record(item), ocr = record(detection.ocr)
    if (!['success', 'uncertain', 'failed'].includes(String(detection.status))) throw new Error('알 수 없는 인식 상태입니다.')
    let bbox: Detection['bbox'] = null
    if (detection.bbox != null) {
      const box = record(detection.bbox)
      bbox = { x: number(box.x), y: number(box.y), width: number(box.width), height: number(box.height) }
      // Invalid coordinates are retained as unavailable; never draw a guessed box.
      if (!boxPercent(bbox, image)) bbox = null
    }
    let match: Detection['match'] = null
    if (detection.match != null) { const book = record(detection.match); match = { bookId: text(book.bookId), title: text(book.title), callNumber: optionalText(book.callNumber) } }
    const confidence = detection.confidence == null ? null : number(detection.confidence)
    if (confidence !== null && (confidence < 0 || confidence > 1)) throw new Error('신뢰도 범위는 0~1이어야 합니다.')
    return { id: text(detection.id), bbox, status: detection.status as RecognitionStatus, ocr: { title: optionalText(ocr.title), callNumber: optionalText(ocr.callNumber), rawText: optionalText(ocr.rawText) }, match, confidence }
  }))
  return { sessionId: text(result.sessionId), image, detections }
}

export function parseHttpShelf(value: unknown): Shelf {
  const shelf = record(value)
  return { id: text(shelf.id), label: `${text(shelf.id)} · ${optionalText(shelf.name) || '서가'}`, cells: unique(list(shelf.slots).map(value => {
    const slot = record(value)
    return { id: text(slot.id), label: `${text(slot.id)} · ${number(slot.position)}번 칸` }
  })) }
}
export function parseHttpShelves(value: unknown): Shelf[] {
  return unique(list(value).map(parseHttpShelf))
}
export function parseHttpSessions(value: unknown): Session[] {
  return unique(list(record(value).items).map(value => {
    const session = record(value)
    const capturedAt = text(session.started_at)
    const states: Record<string, Session['state']> = { IN_PROGRESS: 'processing', COMPLETED: 'completed', INCOMPLETE: 'incomplete' }
    const state = states[text(session.status)]
    if (!state || !Number.isFinite(Date.parse(capturedAt))) throw new Error('스캔 세션 응답 형식이 올바르지 않습니다.')
    return { id: text(session.id), capturedAt, state }
  })).sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt))
}
const identificationState = (status: string | null): RecognitionStatus => {
  if (status === 'IDENTIFIED') return 'success'
  if (status === 'CANDIDATE_ONLY' || status === 'UNCERTAIN') return 'uncertain'
  if (status === 'FAILED' || status === 'UNREGISTERED') return 'failed'
  return 'unknown'
}
export function parseOrderCheck(value: unknown, verificationValue: unknown, sessionId: string, slotId: string): RecognitionResult {
  const result = record(value)
  if (result.scan_session_id !== sessionId || result.slot_id !== slotId) throw new Error('요청한 세션·칸과 응답이 일치하지 않습니다.')
  const verifications = new Map<string, Record<string, unknown>>()
  for (const value of list(record(verificationValue).items)) {
    const verification = record(value)
    if (verification.scan_session_id !== sessionId || (verification.observed_slot_id ?? verification.registered_slot_id) !== slotId) throw new Error('판정 응답의 세션·칸이 일치하지 않습니다.')
    if (verification.observation_id != null) {
      const id = text(verification.observation_id)
      if (verifications.has(id)) throw new Error('최신 판정에 중복 관측 ID가 있습니다.')
      verifications.set(id, verification)
    }
  }
  const detections: Detection[] = []
  const images = list(result.images).map((value, index) => {
    const image = record(value), imageId = String(index)
    const url = optionalText(image.image_url)
    if (url && !/^https?:\/\//i.test(url) && !/^\/(?!\/)/.test(url)) throw new Error('이미지 URL 형식이 올바르지 않습니다.')
    const width = image.image_width == null ? 0 : number(image.image_width)
    const height = image.image_height == null ? 0 : number(image.image_height)
    for (const value of list(image.books)) {
      const book = record(value), id = text(book.observation_id)
      const verification = verifications.get(id)
      const identificationStatus = optionalText(verification?.identification_status)
      let bbox: Detection['bbox'] = null
      if (book.bbox != null) {
        const coordinates = list(book.bbox)
        if (coordinates.length !== 4) throw new Error('bbox는 [x, y, 폭, 높이]여야 합니다.')
        const [x, y, w, h] = coordinates.map(number) as [number, number, number, number]
        if (x >= 0 && y >= 0 && w > 0 && h > 0) bbox = { x, y, width: w, height: h }
      }
      detections.push({ id, imageId, bbox, status: identificationState(identificationStatus), identificationStatus,
        badge: optionalText(verification?.badge), inferred: book.inferred === true,
        catalogTitle: optionalText(book.title), catalogCallNumber: optionalText(book.call_number),
        ocr: { title: null, callNumber: null, rawText: null }, match: book.book_copy_id == null ? null : { bookId: text(book.book_copy_id), title: optionalText(book.title) || '제공되지 않음', callNumber: optionalText(book.call_number) }, confidence: null })
    }
    return { id: imageId, url: url ?? '', width, height }
  })
  return { sessionId, image: null, images: images.filter(image => image.url), detections: unique(detections) }
}
export function parseObservation(value: unknown, detection: Detection, sessionId: string, slotId: string): Detection {
  const observation = record(value)
  if (observation.id !== detection.id || observation.scan_session_id !== sessionId || observation.slot_id !== slotId) throw new Error('요청한 관측·세션·칸과 상세 응답이 일치하지 않습니다.')
  const score = (value: unknown) => {
    const score = number(value)
    if (score < 0 || score > 1) throw new Error('신뢰도 범위는 0~1이어야 합니다.')
    return score
  }
  return { ...detection, ocr: { title: optionalText(observation.title_text), callNumber: optionalText(observation.call_number_text), rawText: optionalText(observation.detected_text) },
    fragments: list(observation.text_fragments).map(text), matchMethod: optionalText(observation.match_method),
    candidates: list(observation.candidates).map(value => { const candidate = record(value); return { bookId: text(candidate.book_copy_id), score: score(candidate.score) } }),
    confidence: observation.identification_confidence == null ? null : score(observation.identification_confidence) }
}
