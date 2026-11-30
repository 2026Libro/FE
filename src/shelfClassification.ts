// KDC main classes for the local general-collection shelves.
// Temporary sample/display minimum, not the real shelf capacity or an upper bound.
export const provisionalShelfLevels = 5
export const zones: Record<string, string> = {
  '000': '총류', '100': '철학', '200': '종교', '300': '사회과학', '400': '자연과학',
  '500': '기술과학', '600': '예술', '700': '언어', '800': '문학', '900': '역사',
}
// Sort explicitly: JS enumerates integer-like keys before the leading-zero key.
export const zoneCodes = Object.keys(zones).sort()
export function zoneLabel(code: string): string {
  return code === 'all' ? '전체 분류 서가' : zones[code] ? `${code} ${zones[code]}` : `${code}구역`
}
