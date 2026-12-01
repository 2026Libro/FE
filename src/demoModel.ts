export { zones } from './shelfClassification.ts'
export type Verdict = 'normal' | 'misplaced' | 'uncertain' | 'unseen'
export type Observation = { verdict: Verdict; place: string | null; flag: string; time: number; job: string }
export type Book = { id: string; title: string; code: string; zone: string; registered: string; initial: Observation }
export type Action = { book: string; type: 'handled' | 'hold'; memo: string; time: number }
export type Scenario = 'normal' | 'uncertain' | 'safety' | 'failure'
export type JobState = 'running' | 'done' | 'review' | 'stopped' | 'failed' | 'cancelled'
export type Job = { id: string; type: 'scan' | 'recheck'; zone: string; book: string | null; scenario: Scenario; state: JobState; start: number; end: number | null }
export type Environment = 'normal' | 'empty' | 'error' | 'offline' | 'readonly'
export type State = { version: 1; environment: Environment; jobs: Job[]; observations: Record<string, Observation[]>; actions: Action[] }
export const verdicts: Record<Verdict, { label: string; css: string; help: string }> = {
  normal: { label: '정상', css: 'status-normal', help: '등록 위치와 관측 위치가 일치합니다.' },
  misplaced: { label: '오배가 의심', css: 'status-misplaced', help: '등록 위치와 관측 위치가 다릅니다. 현장 확인이 필요합니다.' },
  uncertain: { label: '식별 불확실', css: 'status-uncertain', help: '책등을 확실히 식별하지 못했습니다.' },
  unseen: { label: '미관측', css: 'status-not-observed', help: '이번 점검에서 관측되지 않았습니다. 분실을 의미하지 않습니다.' },
}
export const jobLabels: Record<JobState, string> = { running: '진행 중', done: '완료', review: '관리자 확인 필요', stopped: '안전정지', failed: '부분 인출 실패', cancelled: '취소됨' }
export const environments: Record<Environment, string> = { normal: '기본 샘플', empty: '결과 없음', error: '조회 오류', offline: '연결 끊김', readonly: '조회 전용 권한' }
export const scenarios: Record<Scenario, string> = { normal: '정상 진행', uncertain: '관리자 확인 필요', safety: '안전정지', failure: '부분 인출 실패' }
const rows: [string, string, string, string, string, string | null, Verdict, string][] = [
  ['B-1042', '도시를 읽는 시간', '302.1 도53', '300', '300-02 · 2단', '300-03 · 3단', 'misplaced', ''],
  ['B-1057', '작은 정원의 과학', '525.9 작68', '500', '500-01 · 2단', '500-01 · 2단', 'uncertain', '라벨 이상 의심'],
  ['B-1083', '빛의 형태를 그리다', '650.4 빛77', '600', '600-02 · 1단', null, 'unseen', ''],
  ['B-1019', '기록하는 사람들', '020.4 기295', '000', '000-01 · 1단', '000-01 · 1단', 'normal', ''],
  ['B-1061', '데이터로 보는 세상', '005.7 데68', '000', '000-02 · 1단', '000-02 · 1단', 'normal', ''],
  ['B-1089', '한밤의 미술관', '606.9 한42', '600', '600-01 · 3단', '600-01 · 3단', 'normal', '훼손 의심'],
  ['B-1032', '지도 밖의 마을', '980.2 지25', '900', '900-03 · 2단', '900-02 · 1단', 'misplaced', ''],
  ['B-1070', '기계가 움직이는 원리', '550.1 기88', '500', '500-03 · 3단', '500-03 · 3단', 'uncertain', ''],
  ['B-1090', '바람이 머무는 자리', '813.7 바68', '800', '800-03 · 2단', '800-03 · 2단', 'normal', ''],
  ['B-1020', '일상의 사회학', '331.5 일73', '300', '300-01 · 3단', '300-01 · 3단', 'normal', ''],
  ['B-1075', '내일의 로봇', '559.9 내68', '500', '500-02 · 3단', '500-02 · 3단', 'normal', ''],
  ['B-1095', '오후의 작은 영화관', '688.0 오95', '600', '600-03 · 1단', '600-03 · 1단', 'normal', ''],
  ['B-1101', '생각을 여는 질문들', '104 생12', '100', '100-01 · 1단', '100-01 · 1단', 'normal', ''],
  ['B-1102', '세계의 종교 이야기', '200 세14', '200', '200-01 · 2단', '200-01 · 2단', 'normal', ''],
  ['B-1103', '별과 우주의 시간', '443 별15', '400', '400-01 · 1단', '400-01 · 1단', 'normal', ''],
  ['B-1104', '우리말을 만나는 시간', '710 우16', '700', '700-01 · 3단', '700-01 · 3단', 'normal', ''],
]
export const books: Book[] = rows.map(([id, title, code, zone, registered, place, verdict, flag], i) => ({ id, title, code, zone, registered, initial: { place, verdict, flag, time: Date.parse('2026-11-10T01:42:00Z') - i * 60000, job: 'SCAN-001' } }))
export const storageKey = 'libro-local-flow-kdc-v1'
export const fresh = (): State => ({ version: 1, environment: 'normal', jobs: [{ id: 'SCAN-001', type: 'scan', zone: 'all', book: null, scenario: 'normal', state: 'done', start: Date.parse('2026-11-10T01:30:00Z'), end: Date.parse('2026-11-10T01:42:00Z') }], observations: {}, actions: [] })
export function read(): State {
  try {
    const s = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as State | null
    if (s?.version === 1 && Object.hasOwn(environments, s.environment) && Array.isArray(s.jobs) && s.jobs.length && s.jobs.every(j => j && typeof j.id === 'string' && typeof j.start === 'number' && Object.hasOwn(jobLabels, j.state) && Object.hasOwn(scenarios, j.scenario)) && Array.isArray(s.actions) && s.actions.every(a => a && typeof a.book === 'string' && typeof a.memo === 'string' && typeof a.time === 'number') && s.observations && Object.values(s.observations).every(list => Array.isArray(list) && list.every(o => o && Object.hasOwn(verdicts, o.verdict) && typeof o.time === 'number' && typeof o.job === 'string'))) return s
  } catch { /* Storage is optional for this local demo. */ }
  return fresh()
}
export const entries = (s: State, b: Book): Observation[] => [b.initial, ...(s.observations[b.id] ?? [])]
export const latest = (s: State, b: Book): Observation => entries(s, b).at(-1)!
export const actionFor = (s: State, b: Book) => s.actions.filter(a => a.book === b.id).at(-1)
export const stages = (j: Job) => j.type === 'scan' ? ['요청 접수', '점검 분류으로 이동', '서가 촬영', 'AI 분석', '결과 확인'] : ['요청 접수', '서가로 이동', '재촬영·부분 인출 관측', 'AI 재인식', '결과 확인']
export const progress = (j: Job, now: number) => j.state === 'done' ? 100 : j.state === 'review' ? 90 : j.state === 'stopped' ? 56 : j.state === 'failed' ? 67 : Math.min(96, Math.max(0, Math.round(((j.end ?? now) - j.start) / 120)))
export function advance(s: State, now: number): State {
  const job = s.jobs.find(j => j.state === 'running')
  if (!job || now - job.start < 12000) return s
  const state: JobState = ({ normal: 'done', uncertain: 'review', safety: 'stopped', failure: 'failed' } as const)[job.scenario]
  const observations = { ...s.observations }
  if (state === 'done' || state === 'review') books.filter(b => job.type === 'recheck' ? b.id === job.book : job.zone === 'all' || b.zone === job.zone).forEach((b, i) => {
    const old = latest(s, b)
    const result: Observation = job.type === 'recheck' && state === 'done' ? { ...old, verdict: 'normal', flag: '', place: b.registered, job: job.id, time: now } : { ...old, verdict: state === 'review' && i === 0 ? 'uncertain' : old.verdict, job: job.id, time: now }
    observations[b.id] = [...(observations[b.id] ?? []), result]
  })
  return { ...s, observations, jobs: s.jobs.map(j => j.id === job.id ? { ...j, state, end: now } : j) }
}
