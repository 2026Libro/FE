import type { Detection } from './recognition.ts'
import { orderForImage, orderImageForCapture, type AnalysisBook, type CaptureImage, type CaptureOrder } from './temporaryRecognitionApi.ts'

export type InspectionEntry = {
  key: string
  detection: Detection
  serverStatus: string | null
  source: 'inspection' | 'analysis'
  sourceId: string
}

export function inspectionCategory(status: string | null | undefined) {
  if (status === 'NORMAL' || status === 'IN_ORDER') return 'normal'
  if (status === 'OUT_OF_ORDER' || status === 'OUT_OF_PLACE' || status === 'MISPLACED_CONFIRMED') return 'warning'
  return 'unconfirmed'
}

const regionKey = (box: Detection['bbox']) => box ? JSON.stringify([box.x, box.y, box.width, box.height]) : null

/** Match covered regions only; anchor IDs and observation IDs are different namespaces. */
export function buildInspectionReview(books: AnalysisBook[], order: CaptureOrder | undefined, image: CaptureImage, dimensions: { width: number; height: number } | null | undefined) {
  const placements = order ? orderForImage(order, image) : []
  const inspectionImage = order ? orderImageForCapture(order, image) : undefined
  const sameDimensions = !!dimensions && dimensions.width > 0 && dimensions.height > 0
    && dimensions.width === inspectionImage?.width && dimensions.height === inspectionImage?.height
  const frequency = (boxes: Detection['bbox'][]) => {
    const counts = new Map<string, number>()
    for (const box of boxes) { const key = regionKey(box); if (key) counts.set(key, (counts.get(key) ?? 0) + 1) }
    return counts
  }
  const analysisRegions = frequency(books.map(book => book.bbox))
  const inspectionRegions = frequency(placements.map(book => book.bbox))
  const entries: InspectionEntry[] = placements.map(detection => {
    const key = JSON.stringify(['inspection', detection.id])
    return { key, detection: { ...detection, id: key }, serverStatus: order?.sequences[detection.id] ?? null, source: 'inspection', sourceId: detection.id }
  })
  const summary = { normal: 0, warning: 0, unconfirmed: 0 }
  for (const entry of entries) summary[inspectionCategory(entry.serverStatus)]++
  for (const book of books) {
    const region = regionKey(book.bbox)
    // A uniquely identical region in the same original image is already displayed.
    // Do not guess associations from title, score, ID, ordering, or nearby coordinates.
    if (sameDimensions && region && analysisRegions.get(region) === 1 && inspectionRegions.get(region) === 1) continue
    const key = JSON.stringify(['analysis', book.id])
    entries.push({ key, source: 'analysis', sourceId: book.id, serverStatus: null, detection: {
      id: key, bbox: book.bbox, status: 'unknown', catalogTitle: book.title, catalogCallNumber: book.callNumber,
      ocr: { title: null, callNumber: null, rawText: null }, match: null, confidence: null,
    } })
  }
  return { entries, summary, unlinkedCount: entries.length - placements.length, inspectionImage, sameDimensions }
}
