import { zoneLabel } from './shelfClassification.ts'

export type BookLocation = { zone: string | null; shelf: string; level: number }

// Only decode the fields actually present in the local sample location.
// Floor, shelf face, and the book's horizontal order must come from BE/robot data.
export function parseBookLocation(place: string | null): BookLocation | null {
  if (!place) return null
  const match = /^((?:[A-Za-z]+|\d{3})-\d+)\s*·\s*(\d+)단$/.exec(place.trim())
  if (!match || Number(match[2]) < 1) return null
  return { zone: match[1]!.split('-')[0]!, shelf: match[1]!, level: Number(match[2]) }
}

export function locationLabel(place: string | null): string {
  if (!place) return '관측 위치 없음'
  const parsed = parseBookLocation(place)
  return parsed ? `${zoneLabel(parsed.zone!)} · ${parsed.shelf} 서가 · ${parsed.level}단` : place
}
