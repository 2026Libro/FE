import type { AnalysisBook, CaptureAnalysis, CaptureImage } from './temporaryRecognitionApi.ts'

// FE view models only. They do not define or assume the pending AI API contract.
export type CaptureRoundView = { id: string; number: number; imageIds: string[]; bookCount: number | null }
export type IntegratedCaptureView = {
  status: 'pending' | 'processing' | 'completed' | 'failed';
  bookCount: number | null; roundIds: string[];
  books: { id: string; title: string | null; callNumber: string | null; score: number | null; roundIds: string[] }[];
}
export type ReviewTarget = { image: CaptureImage; book: AnalysisBook }

export function integratedBookCount(result?: IntegratedCaptureView): number | null {
  return result?.status === 'completed' ? result.bookCount : null
}

export function roundForImage(rounds: CaptureRoundView[], imageId: string): CaptureRoundView | undefined {
  const matches = rounds.filter(round => Number.isInteger(round.number) && round.number >= 1 && round.imageIds.includes(imageId))
  return matches.length === 1 ? matches[0] : undefined
}

export function captureBookCount(image: CaptureImage, analysis?: CaptureAnalysis): number | null {
  if (analysis) {
    if (analysis.imageId !== image.id || analysis.sessionId !== image.sessionId || analysis.status !== 'DONE') return null
    return analysis.result?.bookCount ?? null
  }
  return image.status === 'DONE' ? image.bookCount : null
}

export function comparisonImages(images: CaptureImage[], beforeId: string, afterId: string) {
  const ordered = [...images].sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt))
  const after = ordered.find(image => image.id === afterId) ?? ordered[0]
  const before = ordered.find(image => image.id === beforeId && image.id !== after?.id) ?? ordered.find(image => image.id !== after?.id)
  return { before, after }
}

export function reviewTargetKey(target: ReviewTarget): string {
  // Anchor IDs can repeat across images and cannot establish cross-round identity.
  return JSON.stringify([target.image.sessionId, target.image.id, target.book.id])
}

export function addReviewTarget(targets: ReviewTarget[], target: ReviewTarget): ReviewTarget[] {
  if (!target.book.bbox || targets.some(item => reviewTargetKey(item) === reviewTargetKey(target))) return targets
  return [...targets, target]
}
