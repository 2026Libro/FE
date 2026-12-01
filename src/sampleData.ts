export type ResultStatus =
  | 'normal'
  | 'suspected_misplaced'
  | 'uncertain'
  | 'not_observed'

export type DetectionBox = {
  x: number
  y: number
  width: number
  height: number
}

export type Shelf = {
  id: string
  name: string
  location: string
  compartmentCount: number
  latestScan: string
  status: 'normal' | 'attention'
}

export type Compartment = {
  id: string
  shelfId: string
  name: string
  level: string
  bookCount: number
  lastScan: string
}

export type ScanSession = {
  id: string
  compartmentId: string
  status: 'completed' | 'running' | 'failed'
  startedAt: string
  duration: string
  resultCount: number
}

export type ScanResult = {
  id: string
  sessionId: string
  title: string
  author: string
  isbn: string
  status: ResultStatus
  confidence: number
  registeredLocation: string
  observedLocation: string
  box: DetectionBox | null
}

export const shelves: Shelf[] = [
  {
    id: 'S-01',
    name: '인문과학 서가',
    location: '중앙도서관 · 1층 · A구역',
    compartmentCount: 6,
    latestScan: '오늘 10:34',
    status: 'attention',
  },
  {
    id: 'S-02',
    name: '사회과학 서가',
    location: '중앙도서관 · 1층 · B구역',
    compartmentCount: 4,
    latestScan: '오늘 09:12',
    status: 'normal',
  },
  {
    id: 'S-03',
    name: '자연과학 서가',
    location: '중앙도서관 · 2층 · A구역',
    compartmentCount: 3,
    latestScan: '어제 16:48',
    status: 'normal',
  },
]

export const compartments: Compartment[] = [
  { id: 'S01-A1', shelfId: 'S-01', name: 'A-1', level: '1단', bookCount: 42, lastScan: '오늘 10:34' },
  { id: 'S01-A2', shelfId: 'S-01', name: 'A-2', level: '2단', bookCount: 38, lastScan: '오늘 10:21' },
  { id: 'S01-A3', shelfId: 'S-01', name: 'A-3', level: '3단', bookCount: 51, lastScan: '오늘 09:56' },
  { id: 'S01-A4', shelfId: 'S-01', name: 'A-4', level: '4단', bookCount: 35, lastScan: '어제 16:40' },
  { id: 'S01-A5', shelfId: 'S-01', name: 'A-5', level: '5단', bookCount: 47, lastScan: '어제 16:22' },
  { id: 'S01-A6', shelfId: 'S-01', name: 'A-6', level: '6단', bookCount: 29, lastScan: '어제 15:58' },
  { id: 'S02-B1', shelfId: 'S-02', name: 'B-1', level: '1단', bookCount: 44, lastScan: '오늘 09:12' },
  { id: 'S02-B2', shelfId: 'S-02', name: 'B-2', level: '2단', bookCount: 37, lastScan: '오늘 08:55' },
  { id: 'S02-B3', shelfId: 'S-02', name: 'B-3', level: '3단', bookCount: 48, lastScan: '어제 17:20' },
  { id: 'S02-B4', shelfId: 'S-02', name: 'B-4', level: '4단', bookCount: 31, lastScan: '어제 16:59' },
  { id: 'S03-A1', shelfId: 'S-03', name: 'A-1', level: '1단', bookCount: 40, lastScan: '어제 16:48' },
  { id: 'S03-A2', shelfId: 'S-03', name: 'A-2', level: '2단', bookCount: 33, lastScan: '어제 16:31' },
  { id: 'S03-A3', shelfId: 'S-03', name: 'A-3', level: '3단', bookCount: 52, lastScan: '어제 16:10' },
]

export const sessions: ScanSession[] = [
  { id: 'SC-2026-1109-014', compartmentId: 'S01-A1', status: 'completed', startedAt: '2026.11.09 10:34', duration: '02:18', resultCount: 5 },
  { id: 'SC-2026-1109-013', compartmentId: 'S01-A1', status: 'completed', startedAt: '2026.11.09 08:12', duration: '02:24', resultCount: 42 },
  { id: 'SC-2026-1108-088', compartmentId: 'S01-A1', status: 'failed', startedAt: '2026.11.08 16:40', duration: '00:32', resultCount: 0 },
  { id: 'SC-2026-1109-012', compartmentId: 'S01-A2', status: 'completed', startedAt: '2026.11.09 10:21', duration: '02:05', resultCount: 38 },
  { id: 'SC-2026-1109-008', compartmentId: 'S02-B1', status: 'completed', startedAt: '2026.11.09 09:12', duration: '02:11', resultCount: 44 },
  { id: 'SC-2026-1108-079', compartmentId: 'S03-A1', status: 'completed', startedAt: '2026.11.08 16:48', duration: '02:31', resultCount: 40 },
]

export const results: ScanResult[] = [
  {
    id: 'R-014-01',
    sessionId: 'SC-2026-1109-014',
    title: '사피엔스',
    author: '유발 하라리',
    isbn: '9788934972464',
    status: 'normal',
    confidence: 0.98,
    registeredLocation: '인문과학 서가 · A-1 · 1단',
    observedLocation: '인문과학 서가 · A-1 · 1단',
    box: { x: 0.085, y: 0.19, width: 0.13, height: 0.62 },
  },
  {
    id: 'R-014-02',
    sessionId: 'SC-2026-1109-014',
    title: '총, 균, 쇠',
    author: '재레드 다이아몬드',
    isbn: '9788970127248',
    status: 'normal',
    confidence: 0.94,
    registeredLocation: '인문과학 서가 · A-1 · 1단',
    observedLocation: '인문과학 서가 · A-1 · 1단',
    box: { x: 0.225, y: 0.16, width: 0.15, height: 0.65 },
  },
  {
    id: 'R-014-03',
    sessionId: 'SC-2026-1109-014',
    title: '생각에 관한 생각',
    author: '대니얼 카너먼',
    isbn: '9788934981214',
    status: 'suspected_misplaced',
    confidence: 0.76,
    registeredLocation: '인문과학 서가 · A-1 · 1단',
    observedLocation: '인문과학 서가 · A-1 · 2단',
    box: { x: 0.39, y: 0.22, width: 0.13, height: 0.6 },
  },
  {
    id: 'R-014-04',
    sessionId: 'SC-2026-1109-014',
    title: '정의란 무엇인가',
    author: '마이클 샌델',
    isbn: '9788960511238',
    status: 'uncertain',
    confidence: 0.52,
    registeredLocation: '인문과학 서가 · A-1 · 1단',
    observedLocation: '인문과학 서가 · A-1 · 1단',
    box: { x: 0.535, y: 0.2, width: 0.14, height: 0.62 },
  },
  {
    id: 'R-014-05',
    sessionId: 'SC-2026-1109-014',
    title: '침묵의 봄',
    author: '레이첼 카슨',
    isbn: '9788972754017',
    status: 'not_observed',
    confidence: 0.21,
    registeredLocation: '인문과학 서가 · A-1 · 1단',
    observedLocation: '관측되지 않음',
    box: null,
  },
  {
    id: 'R-012-01',
    sessionId: 'SC-2026-1109-012',
    title: '넛지',
    author: '리처드 탈러',
    isbn: '9788901093154',
    status: 'normal',
    confidence: 0.96,
    registeredLocation: '인문과학 서가 · A-2 · 2단',
    observedLocation: '인문과학 서가 · A-2 · 2단',
    box: { x: 0.225, y: 0.16, width: 0.15, height: 0.65 },
  },
  {
    id: 'R-008-01',
    sessionId: 'SC-2026-1109-008',
    title: '국가는 왜 실패하는가',
    author: '대런 애쓰모글루',
    isbn: '9788960511962',
    status: 'normal',
    confidence: 0.93,
    registeredLocation: '사회과학 서가 · B-1 · 1단',
    observedLocation: '사회과학 서가 · B-1 · 1단',
    box: { x: 0.39, y: 0.22, width: 0.13, height: 0.6 },
  },
]

export const statusLabels: Record<ResultStatus, string> = {
  normal: '정상',
  suspected_misplaced: '오배가 의심',
  uncertain: '불확실',
  not_observed: '미관측',
}
