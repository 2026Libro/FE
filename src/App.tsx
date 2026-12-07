import { zoneCodes, zoneLabel } from './shelfClassification'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import './flow.css'
import BookLocationPanel from './BookLocationPanel'
import RecognitionPanel from './RecognitionPanel'
import './dashboard.css'
import libroLogo from './assets/libro-logo.svg'
import InspectionWorkspace from './InspectionWorkspace'
import { inspectionView } from './inspectionView'
import { locationLabel } from './bookLocation'
import { actionFor, advance, books, entries, environments, fresh, jobLabels, latest, progress, read, scenarios, stages, storageKey, verdicts, type Book, type Environment, type Job, type Observation, type Scenario, type Verdict } from './demoModel'

type Route = 'inspection' | 'history' | 'tasks' | 'recognition'
type Tab = 'observation' | 'location' | 'history' | 'compare'
type Modal = 'scan' | 'recheck' | 'action' | 'settings' | 'legend' | 'reset' | null
const routes: Record<Route, string> = { inspection: '서가 점검', history: '점검 이력', tasks: '로봇 작업', recognition: 'AI 인식 결과 확인' }
const getRoute = (): Route => Object.hasOwn(routes, location.hash.slice(1)) ? location.hash.slice(1) as Route : 'inspection'
const time = (stamp: number) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(stamp)
function NavigationIcon({ route }: { route: Route }) {
  const paths: Record<Route, ReactNode> = {
    inspection: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    history: <><path d="M3 11a9 9 0 1 1 2.6 7M3 4v7h7" /><path d="M12 7v5l3 2" /></>,
    tasks: <><rect x="4" y="7" width="16" height="13" rx="3" /><path d="M12 3v4M8 12h.01M16 12h.01M8 16h8M1 12v4M23 12v4" /></>,
    recognition: <><path d="M8 3H4a1 1 0 0 0-1 1v4m13-5h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m8 0h4a1 1 0 0 0 1-1v-4" /><path d="m7 12 3 3 7-7" /></>,
  }
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[route]}</svg>
}
function Badge({ value }: { value: Verdict }) { return <span className={`status-chip ${verdicts[value].css}`}><i />{verdicts[value].label}</span> }
function JobBadge({ job }: { job: Job }) { return <span className={`session-state ${job.state === 'running' ? 'running' : ['done', 'review'].includes(job.state) ? 'completed' : 'failed'}`}><i />{jobLabels[job.state]}</span> }
function Empty({ title, children }: { title: string; children?: ReactNode }) { return <div className="empty-state"><span aria-hidden="true">▤</span><h3>{title}</h3><div>{children}</div></div> }
function Dialog({ title, children, close, drawer = false }: { title: string; children: ReactNode; close: () => void; drawer?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const dialog = ref.current!; const previous = document.activeElement as HTMLElement | null; dialog.showModal(); return () => { dialog.close(); previous?.focus() } }, [])
  return <dialog ref={ref} className={`flow-dialog ${drawer ? 'flow-drawer' : ''}`} aria-label={title} onCancel={e => { e.preventDefault(); close() }} onClick={e => { if (e.target === e.currentTarget) { const r = e.currentTarget.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close() } }}><div className="flow-dialog-head"><div><span className="eyebrow">2026 LIBRO · LOCAL DEMO</span><h2>{title}</h2></div><button className="back-button" aria-label={`${title} 닫기`} onClick={close}>✕</button></div>{children}</dialog>
}
function Evidence({ value }: { value: Observation }) { return value.place ? <figure className="flow-evidence"><img src="/sample-spines.svg" alt="실제 촬영물이 아닌 책등 시연 이미지" /><figcaption>시연 이미지 · {time(value.time)} KST</figcaption></figure> : <Empty title="이번 스캔에서 관측되지 않음"><p>표시할 촬영 이미지가 없습니다.</p></Empty> }

function App() {
  const [state, setState] = useState(read)
  const [route, setRoute] = useState<Route>(getRoute)
  const [query, setQuery] = useState('')
  const [zone, setZone] = useState('all')
  const [filter, setFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [historyQuery, setHistoryQuery] = useState('')
  const [historyKind, setHistoryKind] = useState('all')
  const [bookId, setBookId] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('observation')
  const [compareJob, setCompareJob] = useState('')
  const [modal, setModal] = useState<Modal>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  const [now, setNow] = useState(Date.now)
  const [notice, setNotice] = useState('')
  const [storageFailed, setStorageFailed] = useState(false)
  const [loading, setLoading] = useState(false)
  const [requestZone, setRequestZone] = useState('all')
  const [scenario, setScenario] = useState<Scenario>('normal')
  const [retry, setRetry] = useState<Job | null>(null)
  const [draftEnvironment, setDraftEnvironment] = useState<Environment>('normal')
  const [actionType, setActionType] = useState<'handled' | 'hold'>('handled')
  const [memo, setMemo] = useState('')
  const running = state.jobs.find(j => j.state === 'running')
  const blocked = state.environment === 'readonly' || state.environment === 'offline'
  const book = books.find(b => b.id === bookId)
  const observation = book ? latest(state, book) : null
  const action = book ? actionFor(state, book) : null
  const job = state.jobs.find(j => j.id === jobId) ?? state.jobs[0]!
  useEffect(() => { const listen = () => { setRoute(getRoute()); setBookId(null) }; window.addEventListener('hashchange', listen); return () => window.removeEventListener('hashchange', listen) }, [])
  // Report failures from synchronization with the external browser storage.
  // eslint-disable-next-line react/set-state-in-effect
  useEffect(() => { try { localStorage.setItem(storageKey, JSON.stringify(state)) } catch { setStorageFailed(true) } }, [state])
  useEffect(() => { if (!running) return; const timer = window.setInterval(() => { const stamp = Date.now(); setNow(stamp); setState(s => advance(s, stamp)) }, 300); return () => window.clearInterval(timer) }, [running])
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(''), 4500); return () => window.clearTimeout(timer) }, [notice])
  useEffect(() => { if (!loading) return; const timer = window.setTimeout(() => { setState(s => ({ ...s, environment: 'normal' })); setLoading(false) }, 650); return () => window.clearTimeout(timer) }, [loading])
  function go(next: Route) { location.hash = next; setRoute(next); setBookId(null) }
  function openBook(b: Book, target: Tab = 'observation', compare = '') { setBookId(b.id); setTab(target); setCompareJob(compare) }
  function request(type: 'scan' | 'recheck', previous: Job | null = null) { if (blocked || running) return; setRetry(previous); setRequestZone(previous?.zone ?? zone); setScenario('normal'); setModal(type) }
  function start() {
    const target = retry?.book ?? bookId
    if (blocked || running || (modal === 'recheck' && !target)) return
    const stamp = Date.now()
    const next: Job = { id: `${modal === 'recheck' ? 'RE' : 'SCAN'}-${stamp}`, type: modal === 'recheck' ? 'recheck' : 'scan', zone: requestZone, book: modal === 'recheck' ? target : null, scenario, state: 'running', start: stamp, end: null }
    setState(s => ({ ...s, environment: s.environment === 'empty' ? 'normal' : s.environment, jobs: [next, ...s.jobs] })); setJobId(next.id); setNow(stamp); setModal(null); go('tasks'); setNotice('시연 작업을 시작했습니다. 실제 로봇에는 전송되지 않습니다.')
  }
  function recover() { if (state.environment === 'error') setLoading(true); else setState(s => ({ ...s, environment: 'normal' })) }
  function clear() { setQuery(''); setZone('all'); setFilter('all'); setPage(1) }
  const available = state.environment === 'empty' ? [] : books
  const { matched, counts } = inspectionView(state, available, query, zone, filter)
  const pages = Math.max(1, Math.ceil(matched.length / 6)), safePage = Math.min(page, pages)
  const records = available.filter(b => `${b.title} ${b.id} ${b.code}`.toLowerCase().includes(historyQuery.trim().toLowerCase())).flatMap(b => [
    ...(historyKind === 'action' ? [] : entries(state, b).map(o => ({ key: `${b.id}-${o.job}`, book: b, time: o.time, label: o.job.startsWith('RE') ? '재인식' : '서가 관측', text: o.place ?? '미관측', verdict: o.verdict, job: o.job }))),
    ...(historyKind === 'observation' ? [] : state.actions.filter(a => a.book === b.id).map(a => ({ key: `${b.id}-${a.time}`, book: b, time: a.time, label: a.type === 'handled' ? '현장 조치 등록' : '처리 보류', text: a.memo || '메모 없음', verdict: null, job: '' }))),
  ]).sort((a, b) => b.time - a.time)
  const unavailable = loading || state.environment === 'error'
  const errorContent = <Empty title={loading ? '결과를 불러오는 중입니다' : '점검 결과를 불러오지 못했습니다'}><p>{loading ? '샘플 데이터를 다시 조회하고 있습니다.' : '시연용 조회 오류입니다.'}</p>{!loading && <button className="back-button" onClick={recover}>다시 조회</button>}</Empty>


  return <div className="app-shell">
    <aside className="sidebar"><div className="workspace-label">WORKSPACE</div><nav className="flow-nav" aria-label="관리자 메뉴">{(Object.entries(routes) as [Route, string][]).map(([key, label]) => <a key={key} href={`#${key}`} className={`side-link ${route === key ? 'active' : ''}`} title={label} aria-label={label} aria-current={route === key ? 'page' : undefined}><span className="side-icon" aria-hidden="true"><NavigationIcon route={key} /></span><span>{label}</span></a>)}</nav><div className="sidebar-bottom">{route !== 'recognition' && <div className="connection-card"><span className="connection-dot" /><div><strong>샘플 데이터</strong><small>실제 로봇 연결 없음</small></div></div>}<div className="profile"><div className="avatar">관</div><div><strong>{state.environment === 'readonly' ? '조회 전용' : '관리자'}</strong><small>도서관 운영팀</small></div></div></div></aside>
    <main className="main-area"><header className="topbar"><div className="topbar-identity"><a className="libro-logo-link" href="#inspection" aria-label="LIBRO home"><img className="libro-logo" src={libroLogo} alt="LIBRO" width="1060" height="570" /></a><div className="topbar-context"><span>관리자</span><span className="crumb-slash">/</span><strong>{routes[route]}</strong></div></div><div className="topbar-actions"><span className="demo-pill"><i /> {route === 'recognition' ? 'AI RESULTS' : 'DEMO MODE'}</span>{route !== 'recognition' && <button className="back-button" onClick={() => { setDraftEnvironment(state.environment); setModal('settings') }}>시연 설정</button>}<div className="top-avatar">관</div></div></header><div className="content">
      {storageFailed && <div className="hint-banner" role="status">브라우저 저장소를 사용할 수 없어 현재 탭에서만 시연 기록을 유지합니다.</div>}
      {blocked && route !== 'recognition' && <div className="flow-banner"><div><strong>{state.environment === 'offline' ? '로봇 연결 끊김 · 시연' : '조회 전용 권한 · 시연'}</strong><p>{state.environment === 'offline' ? '마지막 샘플 결과를 표시합니다. 연결 복구 후 작업을 요청할 수 있습니다.' : '결과와 이력을 조회할 수 있습니다. 처리 등록과 작업 요청은 제한됩니다.'}</p></div>{state.environment === 'offline' && <button className="back-button" onClick={recover}>연결 복구</button>}</div>}
      <section className="page-heading"><div><div className="eyebrow">{route === 'recognition' ? 'AI RECOGNITION' : route === 'inspection' ? 'LIBRARY INVENTORY' : route === 'history' ? 'AUDIT TRAIL' : 'ROBOT ACTIVITY'}</div><h1>{routes[route]}</h1><p>{route === 'recognition' ? '촬영 이미지와 OCR 원문, 도서 식별 결과를 확인하세요.' : route === 'inspection' ? '로봇의 점검 결과를 살피고 조치가 필요한 도서를 확인하세요.' : route === 'history' ? '도서별 관측과 관리자 처리 기록을 시간순으로 확인하세요.' : '요청한 점검의 진행 단계와 결과를 확인하세요.'}</p></div>{(route === 'inspection' || route === 'tasks') && <button className="flow-primary" disabled={blocked || !!running} onClick={() => request('scan')}>＋ 새 점검 요청</button>}</section>
      {route === 'recognition' && <RecognitionPanel />}
      {route === 'inspection' && <InspectionWorkspace state={state} now={now} available={available} counts={counts} matched={matched} unavailable={unavailable} query={query} zone={zone} filter={filter} page={safePage} pages={pages} setQuery={value => { setQuery(value); setPage(1) }} setZone={value => { setZone(value); setPage(1) }} setFilter={value => { setFilter(value); setPage(1) }} setPage={setPage} openBook={openBook} openJob={selected => { setJobId(selected.id); go('tasks') }} showHistory={() => go('history')} showLegend={() => setModal('legend')} recover={state.environment === 'empty' ? recover : clear} errorContent={errorContent} />}
      {route === 'history' && <section className="flow-card flow-page-card"><div className="flow-card-head"><div><h2>장서별 기록</h2><p>기록을 선택하면 상세와 이전 관측을 확인할 수 있습니다.</p></div><button className="back-button" onClick={() => go('tasks')}>로봇 작업 이력 →</button></div><div className="flow-filters"><input type="search" aria-label="이력 도서 검색" placeholder="도서명, ID, 청구기호 검색" value={historyQuery} onChange={e => setHistoryQuery(e.target.value)} /><select aria-label="기록 유형" value={historyKind} onChange={e => setHistoryKind(e.target.value)}><option value="all">전체 기록</option><option value="observation">관측·재인식</option><option value="action">관리자 확인</option></select></div>{unavailable ? errorContent : records.length ? <div className="flow-records">{records.map(r => <button className="flow-record" key={r.key} onClick={() => openBook(r.book, r.job && r.job !== 'SCAN-001' ? 'compare' : 'history', r.job)}><span className="session-icon">{r.verdict ? '▤' : '✓'}</span><span><strong>{r.book.title}</strong><small>{r.book.id} · {r.label}</small><small>{r.text}</small></span><time>{time(r.time)} KST</time>{r.verdict ? <Badge value={r.verdict} /> : <span className="status-chip status-not-observed">관리자 확인</span>}<span>→</span></button>)}</div> : <Empty title="표시할 점검 이력이 없습니다"><p>검색어나 기록 유형, 시연 설정을 확인하세요.</p></Empty>}</section>}
      {route === 'tasks' && <div className="flow-task-board flow-page-card"><section className="flow-card"><div className="flow-card-head"><div><h2>작업 이력</h2><p>이 브라우저에서 실행한 시연 작업입니다.</p></div></div>{state.jobs.map(j => <button key={j.id} className={`flow-job-row ${job.id === j.id ? 'selected' : ''}`} aria-pressed={job.id === j.id} onClick={() => setJobId(j.id)}><strong>{j.type === 'scan' ? '서가 점검' : '도서 재점검'}</strong><JobBadge job={j} /><small>{j.book ?? (zoneLabel(j.zone))} · {time(j.start)}</small></button>)}</section><section className="flow-card"><div className="flow-card-head"><div><h2>{job.type === 'scan' ? '서가 점검' : '도서 재점검'}</h2><p>{job.id}</p></div><JobBadge job={job} /></div><div className="flow-task-detail"><p>{job.book ? books.find(b => b.id === job.book)?.title : zoneLabel(job.zone)}</p><div className="flow-progress-title"><strong>{progress(job, now)}%</strong><small>시연 진행률 · 실제 로봇 연결 없음</small></div><progress value={progress(job, now)} max={100} aria-label="작업 진행률" /><ol className="flow-stages">{stages(job).map((label, i) => <li key={label} className={i <= Math.floor(progress(job, now) / 25) ? 'reached' : ''}><span>{i + 1}</span><strong>{label}</strong></li>)}</ol><p className="flow-task-message" role="status">{job.state === 'running' ? '샘플 작업을 진행하고 있습니다.' : job.state === 'done' ? '결과를 수신했습니다. 점검 결과와 전후 비교를 확인하세요.' : job.state === 'review' ? '식별이 불확실해 관리자 확인이 필요합니다.' : job.state === 'cancelled' ? '작업이 취소됐습니다. 새 관측 결과는 생성하지 않았습니다.' : '작업이 중단됐습니다. 현장 상태를 확인한 후 다시 요청하세요.'}</p><div className="flow-actions">{['done', 'review'].includes(job.state) && <button className="flow-primary" onClick={() => { const b = books.find(b => b.id === job.book); if (b) openBook(b, 'compare', job.id); else { clear(); setZone(job.zone); go('inspection') } }}>{job.type === 'recheck' ? '전후 비교 보기' : '점검 결과 보기'}</button>}{job.state === 'running' ? <button className="back-button" disabled={blocked} onClick={() => { setState(s => ({ ...s, jobs: s.jobs.map(j => j.id === job.id ? { ...j, state: 'cancelled', end: Date.now() } : j) })); setNotice('시연 작업을 취소했습니다.') }}>점검 취소</button> : ['stopped', 'failed', 'cancelled'].includes(job.state) && <button className="back-button" disabled={blocked || !!running} onClick={() => request(job.type === 'scan' ? 'scan' : 'recheck', job)}>다시 요청</button>}</div></div></section></div>}
      <footer className="page-footer"><span>2026 LIBRO <b>·</b> 관리자 점검 화면</span><span>{route === 'recognition' ? 'AI 인식 결과 · API 주소 직접 연결' : <>샘플 데이터 기반 <b>·</b> {storageFailed ? '현재 탭에서 유지' : '시연 기록은 이 브라우저에 저장됩니다'}</>}</span></footer>
    </div></main>

    {book && observation && <Dialog title={book.title} drawer close={() => setBookId(null)}><div className="flow-drawer-meta">{book.id} · 청구기호 {book.code}</div><div className="flow-tabs" role="group" aria-label="도서 상세 보기">{([['observation', '관측 상세'], ['location', '위치 안내'], ['history', '도서 이력'], ['compare', '전후 비교']] as [Tab, string][]).map(([key, label]) => <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>)}</div><div className="flow-drawer-body">
      {tab === 'observation' && <><section className="flow-detail-block"><h3>판정 및 처리 상태</h3><div className="flow-decision"><div><small>판정</small><Badge value={observation.verdict} />{observation.flag && <small className="flow-flag">{observation.flag}</small>}</div><div><small>관리자 처리</small><strong>{running?.book === book.id ? '재점검 진행 중' : !action ? '처리 기록 없음' : action.type === 'hold' ? '처리 보류' : '현장 조치 등록됨'}</strong></div></div><p>{verdicts[observation.verdict].help}</p></section><section className="flow-detail-block"><h3>도서 위치</h3><div className="flow-place-grid"><div><small>장서 DB 등록 위치</small><strong>{locationLabel(book.registered)}</strong></div><div><small>로봇 관측 위치</small><strong>{locationLabel(observation.place)}</strong></div></div><p>관측 결과는 등록 위치와 별도로 기록됩니다.</p><button className="flow-text-button" onClick={() => setTab("location")}>분류·서가·단 위치 도식 보기 →</button></section><section className="flow-detail-block"><h3>촬영 근거</h3><Evidence value={observation} /></section><section className="flow-detail-block"><h3>다음 단계</h3><p>{action?.type === 'handled' ? '현장 조치를 등록했습니다. 재점검을 요청해 이전 관측과 비교하세요.' : observation.verdict !== 'normal' || observation.flag ? '현장 상태를 확인하고 처리 내용을 등록한 뒤 재점검을 요청하세요.' : '등록 위치와 일치하는 샘플 결과입니다.'}</p>{action?.memo && <blockquote>{action.memo}</blockquote>}{state.jobs.some(j => j.book === book.id) && <button className="flow-text-button" onClick={() => { setJobId(state.jobs.find(j => j.book === book.id)!.id); go('tasks') }}>연결된 로봇 작업 보기 →</button>}</section></>}
      {tab === 'location' && <BookLocationPanel book={book} observation={observation} />}
      {tab === 'history' && <section className="flow-detail-block"><h3>관측 및 관리자 확인 기록</h3>{[...entries(state, book).map(o => ({ key: o.job, time: o.time, title: o.job.startsWith('RE') ? '재인식' : '서가 관측', text: `${o.place ?? '미관측'} · ${verdicts[o.verdict].label}`, job: o.job })), ...state.actions.filter(a => a.book === book.id).map(a => ({ key: String(a.time), time: a.time, title: a.type === 'handled' ? '현장 조치 등록' : '처리 보류', text: a.memo || '메모 없음', job: '' }))].sort((a, b) => b.time - a.time).map(r => <article className="flow-timeline" key={r.key}><small>{time(r.time)} KST</small><h4>{r.title}</h4><p>{r.text}</p>{r.job && r.job !== 'SCAN-001' && <button className="flow-text-button" onClick={() => { setCompareJob(r.job); setTab('compare') }}>이전 관측과 비교 →</button>}</article>)}</section>}
      {tab === 'compare' && (() => { const list = entries(state, book); if (list.length < 2) return <Empty title="비교할 관측이 아직 없습니다"><p>현장 조치 등록 후 재점검을 완료하면 전후 결과를 비교할 수 있습니다.</p></Empty>; const index = Math.max(1, compareJob ? list.findIndex(o => o.job === compareJob) : list.length - 1); const after = list[index]!; return <section className="flow-detail-block"><h3>같은 도서의 관측 비교</h3><label className="flow-field">비교할 관측<select value={after.job} onChange={e => setCompareJob(e.target.value)}>{list.slice(1).map(o => <option value={o.job} key={o.job}>{time(o.time)} · {o.job}</option>)}</select></label><div className="flow-compare">{[list[index - 1]!, after].map((o, i) => <div key={o.job}><h4>{i === 0 ? '이전 관측' : '선택 관측'}</h4><small>{time(o.time)} KST</small><Evidence value={o} /><Badge value={o.verdict} /><p>{o.place ?? '관측 위치 없음'}</p></div>)}</div><p>장서 DB 등록 위치 · {book.registered}</p></section> })()}
    </div><div className="flow-dialog-foot"><button className="back-button" disabled={blocked || !!running || (observation.verdict === 'normal' && !observation.flag && !action)} onClick={() => { setMemo(''); setActionType('handled'); setModal('action') }}>처리 등록</button><button className="flow-primary" disabled={blocked || !!running || action?.type !== 'handled'} onClick={() => request('recheck')}>재점검 요청</button></div></Dialog>}

    {modal && <Dialog title={modal === 'scan' ? '새 점검 요청' : modal === 'recheck' ? '도서 재점검 요청' : modal === 'action' ? '관리자 처리 등록' : modal === 'legend' ? '도서 판정 범례' : modal === 'reset' ? '샘플 기록 초기화' : '시연 설정'} close={() => setModal(null)}>
      {(modal === 'scan' || modal === 'recheck') && <form onSubmit={e => { e.preventDefault(); start() }}><div className="flow-modal-body"><p>요청은 이 브라우저에서 모의 실행됩니다.</p>{modal === 'scan' ? <label className="flow-field">점검 분류<select value={requestZone} onChange={e => setRequestZone(e.target.value)}><option value="all">전체 분류</option>{zoneCodes.map(z => <option key={z} value={z}>{zoneLabel(z)}</option>)}</select></label> : <p><strong>{books.find(b => b.id === (retry?.book ?? bookId))?.title}</strong></p>}<label className="flow-field">시연 시나리오<select value={scenario} onChange={e => setScenario(e.target.value as Scenario)}>{Object.entries(scenarios).filter(([key]) => modal === 'recheck' || key !== 'failure').map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>{retry && <label className="flow-check"><input type="checkbox" required /><span>현장 상태를 확인한 상황으로 시연합니다.</span></label>}<div className="hint-banner">실제 API 호출이나 로봇 동작은 발생하지 않습니다.</div></div><div className="flow-dialog-foot"><button type="button" className="back-button" onClick={() => setModal(null)}>취소</button><button className="flow-primary" disabled={blocked || !!running}>요청 시작</button></div></form>}
      {modal === 'action' && <form onSubmit={e => { e.preventDefault(); if (!book || blocked || running) return; setState(s => ({ ...s, actions: [...s.actions, { book: book.id, type: actionType, memo: memo.trim(), time: Date.now() }] })); setModal(null); setNotice('시연 처리 내용을 저장했습니다. 판정과 등록 위치는 변경되지 않습니다.') }}><div className="flow-modal-body"><p>{book?.title} · {book?.id}</p><label className="flow-field">처리 상태<select value={actionType} onChange={e => setActionType(e.target.value as 'handled' | 'hold')}><option value="handled">현장 조치 등록</option><option value="hold">처리 보류</option></select></label><label className="flow-field">조치 메모 · 선택<textarea rows={3} maxLength={240} value={memo} onChange={e => setMemo(e.target.value)} placeholder="예: 등록 위치의 서가에 도서를 배치했습니다." /></label><div className="hint-banner">시연 기록입니다. 실제 BE의 수동 수정 기능과 연결되지 않습니다.</div></div><div className="flow-dialog-foot"><button type="button" className="back-button" onClick={() => setModal(null)}>취소</button><button className="flow-primary" disabled={blocked || !!running}>처리 저장</button></div></form>}
      {modal === 'settings' && <form onSubmit={e => { e.preventDefault(); if (!running) setState(s => ({ ...s, environment: draftEnvironment })); setModal(null) }}><div className="flow-modal-body"><label className="flow-field">화면 상태<select disabled={!!running} value={draftEnvironment} onChange={e => setDraftEnvironment(e.target.value as Environment)}>{Object.entries(environments).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><p>{running ? '진행 중인 작업이 끝나면 환경을 바꿀 수 있습니다.' : '예외 상황도 샘플 데이터로 확인할 수 있습니다.'}</p><button type="button" className="back-button" disabled={!!running} onClick={() => setModal('reset')}>샘플 기록 초기화</button></div><div className="flow-dialog-foot"><button type="button" className="back-button" onClick={() => setModal(null)}>취소</button><button className="flow-primary">적용</button></div></form>}
      {modal === 'legend' && <div className="flow-modal-body">{Object.entries(verdicts).map(([key, info]) => <div className="flow-legend" key={key}><Badge value={key as Verdict} /><p>{info.help}</p></div>)}<div className="hint-banner">훼손·라벨 이상 의심은 위치 판정과 별도인 시연 표시입니다.</div></div>}
      {modal === 'reset' && <><div className="flow-modal-body"><p>이 브라우저의 시연 작업과 조치 기록을 초기 상태로 되돌립니다.</p></div><div className="flow-dialog-foot"><button className="back-button" onClick={() => setModal('settings')}>돌아가기</button><button className="flow-primary" disabled={!!running} onClick={() => { setState(fresh()); setJobId(null); setBookId(null); clear(); setModal(null); setNotice('샘플 기록을 초기화했습니다.') }}>초기화</button></div></>}
    </Dialog>}
    <div className={`flow-toast ${notice ? 'visible' : ''}`} role="status">{notice}</div>
  </div>
}
export default App
