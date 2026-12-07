export type RegionAppearance = { color: string; label: string; textColor: string }

export const scoreLegend = [
  { color: '#2563EB', label: '90점 이상', textColor: '#FFFFFF' },
  { color: '#EAB308', label: '70점 이상 · 90점 미만', textColor: '#1F2937' },
  { color: '#F97316', label: '40점 이상 · 70점 미만', textColor: '#1F2937' },
  { color: '#DC2626', label: '40점 미만', textColor: '#FFFFFF' },
  { color: '#9CA3AF', label: '점수 없음', textColor: '#1F2937' },
] as const

export function identificationScoreLabel(score: number | null | undefined): string {
  if (score == null || !Number.isFinite(score)) return '미제공'
  return `${new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 }).format(score * 100)}점`
}

export function identificationAppearance(score: number | null | undefined): RegionAppearance {
  const band = score == null || !Number.isFinite(score) ? scoreLegend[4]
    : score >= 0.9 ? scoreLegend[0] : score >= 0.7 ? scoreLegend[1] : score >= 0.4 ? scoreLegend[2] : scoreLegend[3]
  return { ...band, label: `식별 점수 ${identificationScoreLabel(score)}` }
}

export const inspectionLegend = [
  { color: '#16A34A', label: '정상', textColor: '#FFFFFF' },
  { color: '#F97316', label: '순서 오류', textColor: '#1F2937' },
  { color: '#DC2626', label: '위치 오류', textColor: '#FFFFFF' },
  { color: '#9CA3AF', label: '미확인', textColor: '#1F2937' },
] as const

export function inspectionAppearance(status: string | null | undefined): RegionAppearance {
  if (status === 'IN_ORDER' || status === 'NORMAL') return { ...inspectionLegend[0], label: '정상' }
  if (status === 'OUT_OF_ORDER') return { ...inspectionLegend[1] }
  if (status === 'OUT_OF_PLACE') return { ...inspectionLegend[2] }
  if (status === 'MISPLACED_CONFIRMED') return { ...inspectionLegend[2], label: '오배가 확정' }
  return { ...inspectionLegend[3], label: '미확인' }
}
