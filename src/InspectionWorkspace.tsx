import { zones, zoneCodes, zoneLabel } from './shelfClassification'
import type { ReactNode } from 'react'
import { latest, progress, verdicts, jobLabels, type State, type Book, type Job } from './demoModel'
import { locationLabel } from './bookLocation'

type Props = {
  state: State; now: number; available: Book[]; matched: Book[]; unavailable: boolean;
  counts: Record<'all' | 'normal' | 'misplaced' | 'other', number>;
  query: string; zone: string; filter: string; page: number; pages: number;
  setQuery: (value: string) => void; setZone: (value: string) => void; setFilter: (value: string) => void;
  setPage: (value: number) => void; openBook: (book: Book, tab?: 'observation' | 'location') => void;
  openJob: (job: Job) => void; showHistory: () => void; showLegend: () => void; recover: () => void;
  errorContent: ReactNode;
}
const stamp = (value: number) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(value)

function RobotPortrait() {
  return <svg viewBox="0 0 180 150" fill="none" role="img" aria-label="LIBRO 도서관 로봇 일러스트"><ellipse cx="90" cy="132" rx="46" ry="7" fill="#bac9c9" opacity=".45" /><path d="M90 25V16" stroke="#394d43" strokeWidth="4" strokeLinecap="round" /><circle cx="90" cy="13" r="6" fill="#eaff8d" /><rect x="52" y="32" width="76" height="58" rx="23" fill="#f9fcf5" /><rect x="62" y="44" width="56" height="29" rx="13" fill="#293b32" /><circle cx="78" cy="58" r="4" fill="#eaff8d" /><circle cx="102" cy="58" r="4" fill="#eaff8d" /><path d="M85 68q5 4 10 0" stroke="#eaff8d" strokeWidth="2" strokeLinecap="round" /><rect x="61" y="89" width="58" height="36" rx="13" fill="#c7dfc3" /><path d="M90 101c-6-4-13-4-18-2v15c5-2 12-1 18 3 6-4 13-5 18-3V99c-5-2-12-2-18 2Z" fill="#f8fbf1" /><path d="M90 102v14" stroke="#91b78b" strokeWidth="2" /><rect x="43" y="92" width="12" height="24" rx="6" fill="#f9fcf5" /><rect x="125" y="92" width="12" height="24" rx="6" fill="#f9fcf5" /><rect x="66" y="123" width="15" height="8" rx="4" fill="#394d43" /><rect x="99" y="123" width="15" height="8" rx="4" fill="#394d43" /></svg>
}

export default function InspectionWorkspace(p: Props) {
  const running = p.state.jobs.find(j => j.state === 'running')
  const current = running ?? p.state.jobs[0]!
  const normal = p.available.filter(b => latest(p.state, b).verdict === 'normal').length
  const overview = [
    { key: 'all', label: '전체 도서', count: p.counts.all },
    { key: 'normal', label: '정상 배치', count: p.counts.normal },
    { key: 'misplaced', label: '오배가 의심', count: p.counts.misplaced },
    { key: 'other', label: '추가 확인', count: p.counts.other },
  ]
  const recent = [...p.state.jobs.map(j => ({ id: j.id, time: j.end ?? j.start, title: j.type === 'scan' ? '서가 점검' : '도서 재점검', text: jobLabels[j.state], job: j })), ...p.state.actions.map((a, i) => ({ id: `action-${i}`, time: a.time, title: a.type === 'handled' ? '현장 조치 등록' : '처리 보류', text: p.available.find(b => b.id === a.book)?.title ?? a.book, job: null }))].sort((a, b) => b.time - a.time).slice(0, 4)
  return <div className="studio-workspace">
    <div className="studio-center">
      <section className="studio-results" aria-label="점검 결과">
        <div className="studio-section-title"><h2>점검 도서 <span>{p.unavailable ? '—' : p.matched.length}</span></h2><button className="studio-round" onClick={p.showLegend} aria-label="판정 범례">?</button></div>
        <div className="studio-filters"><input type="search" value={p.query} placeholder="도서명·ID·위치 검색" aria-label="도서명, ID, 청구기호, 위치 검색" onChange={e => p.setQuery(e.target.value)} /><select aria-label="분류 필터" value={p.zone} onChange={e => p.setZone(e.target.value)}><option value="all">전체 분류</option>{zoneCodes.map(z => <option key={z} value={z}>{zoneLabel(z)}</option>)}</select><select aria-label="판정 필터" value={p.filter} onChange={e => p.setFilter(e.target.value)}><option value="all">전체 판정</option>{Object.entries(verdicts).map(([key, v]) => <option key={key} value={key}>{v.label}</option>)}<option value="other">추가 확인</option><option value="flag">훼손·라벨 의심</option></select></div>
        <div className="studio-book-list" aria-live="polite">{p.unavailable ? p.errorContent : p.matched.length ? p.matched.slice((p.page - 1) * 6, p.page * 6).map(b => {
          const o = latest(p.state, b)
          return <article className={`studio-book-row verdict-${o.verdict}`} key={b.id}>
            <button className="studio-book-open" onClick={() => p.openBook(b)}><span className="studio-book-dot" aria-hidden="true">{o.verdict === 'normal' ? '✓' : o.verdict === 'uncertain' ? '?' : o.verdict === 'unseen' ? '–' : '!'}</span><span><strong>{b.title}</strong><small>{zoneLabel(b.zone)} · {b.code}</small></span></button>
            <span className="studio-verdict">{verdicts[o.verdict].label}{o.flag && <small>{o.flag}</small>}</span>
            <button className="studio-location" aria-label={`${b.title} 위치 안내`} onClick={() => p.openBook(b, 'location')}>{o.place ? locationLabel(o.place) : '미관측'} <span>↗</span></button>
          </article>
        }) : <div className="studio-empty"><p>{p.state.environment === 'empty' ? '아직 점검 결과가 없습니다.' : '조건에 맞는 도서가 없습니다.'}</p><button className="back-button" onClick={p.recover}>{p.state.environment === 'empty' ? '기본 샘플 보기' : '필터 초기화'}</button></div>}</div>
        <div className="studio-pagination"><small>{p.unavailable ? '조회 결과 없음' : `총 ${p.matched.length}권 · ${p.matched.length ? (p.page - 1) * 6 + 1 : 0}–${Math.min(p.page * 6, p.matched.length)}권 표시`}</small><div><button disabled={p.page === 1} onClick={() => p.setPage(p.page - 1)} aria-label="이전 페이지">←</button><span>{p.page} / {p.pages}</span><button disabled={p.page === p.pages} onClick={() => p.setPage(p.page + 1)} aria-label="다음 페이지">→</button></div></div>
      </section>

      <section className="studio-progress"><div className="studio-section-title"><h2>서가 현황</h2><span className="studio-caption">최신 관측</span></div><div className="studio-chart-panel"><small>등록 위치와 일치하는 도서</small><div className="studio-big-number">{p.unavailable ? '—' : normal}<span> / {p.unavailable ? '—' : p.available.length}권</span><b>{p.unavailable ? '—' : `${p.available.length ? Math.round(normal / p.available.length * 100) : 0}%`}</b></div><div className="studio-chart" role="img" aria-label={p.unavailable ? '서가 현황 조회 오류' : `분류별 정상 도서. ${zoneCodes.map(z => `${z}분류 ${p.available.filter(b => b.zone === z && latest(p.state, b).verdict === 'normal').length}권`).join(', ')}`}>
        {zoneCodes.map(z => { const count = p.available.filter(b => b.zone === z && latest(p.state, b).verdict === 'normal').length; const total = p.available.filter(b => b.zone === z).length; return <div className="studio-chart-column" key={z}><div className="studio-bar-track"><span className={z === p.zone || (p.zone === 'all' && z === '800') ? 'striped' : ''} style={{ height: `${p.unavailable || !total ? 0 : count / total * 100}%` }}>{!p.unavailable && count > 0 && <b>{count}</b>}</span></div><strong>{z}</strong><small>{zones[z]}</small></div> })}
      </div><p className="studio-chart-note">각 막대는 해당 분류의 정상 도서 비율입니다.</p></div></section>

      <section className="studio-overview"><div className="studio-section-title"><div><h2>한눈에 보기</h2><p>현재 검색·분류 기준 · 숫자를 누르면 해당 판정만 표시합니다.</p></div><span className="studio-spark" aria-hidden="true">↗</span></div><div className="studio-overview-bars">{overview.map((m, i) => <button key={m.key} className={`studio-overview-bar ${p.filter === m.key ? 'selected' : ''}`} style={{ minHeight: `${100 + (i === 0 ? 35 : i === 2 ? 65 : i === 1 ? 10 : 0)}px` }} aria-pressed={p.filter === m.key} onClick={() => p.setFilter(m.key)}><span>{m.label}</span><strong>{p.unavailable ? '—' : m.count}</strong><small>권 <span>↗</span></small></button>)}</div></section>

      <section className="studio-history"><div className="studio-section-title"><h2>최근 작업</h2><button className="studio-round" onClick={p.showHistory} aria-label="전체 점검 이력 보기">↗</button></div><div className="studio-job-list">{p.state.jobs.slice(0, 3).map((j, i) => <button key={j.id} onClick={() => p.openJob(j)}><span className={`studio-job-icon tone-${i % 3}`}>{j.type === 'scan' ? '↗' : '↻'}</span><span><strong>{j.type === 'scan' ? '서가 점검' : '도서 재점검'}</strong><small>{j.book ?? (zoneLabel(j.zone))} · {stamp(j.start)}</small></span><em>{jobLabels[j.state]}</em></button>)}</div><button className="studio-history-note" onClick={p.showHistory}><span>관측부터 현장 조치까지,<br />변경 기록을 이어서 확인하세요.</span><b>↗</b></button></section>
    </div>

    <aside className="studio-rail"><section className="studio-robot"><div className="studio-robot-portrait"><RobotPortrait /><h2>LIBRO-01</h2><p>서가를 살피는 작은 동료</p><span className="studio-robot-state"><i />{p.state.environment === 'offline' ? '연결 끊김 · 시연' : running ? '점검 중 · 시연' : '대기 중 · 시연'}</span></div><p className="studio-robot-description">{running ? '요청한 분류의 점검을 진행하고 있어요.' : '다음 점검을 준비하고 있어요.'}<br />현재는 샘플 데이터로 동작합니다.</p><button className="studio-lime-button" onClick={() => p.openJob(current)}>로봇 작업 확인 <span>↗</span></button><div className="studio-robot-progress"><div><span>{running ? '현재 작업' : '최근 작업'} 진행률</span><strong>{progress(current, p.now)}%</strong></div><progress aria-label="점검 진행률" max={100} value={progress(current, p.now)} /></div></section>
      <section className="studio-feed"><div className="studio-section-title"><h2>활동 기록</h2><span className="studio-caption">LOCAL</span></div>{recent.map(r => <article key={r.id}><span className="studio-feed-dot" /><div><strong>{r.title}</strong><p>{r.text}</p><time>{stamp(r.time)} KST</time>{r.job && <button onClick={() => p.openJob(r.job!)}>작업 보기 ↗</button>}</div></article>)}<button className="studio-feed-all" onClick={p.showHistory}>점검 이력 모두 보기 <span>↗</span></button></section>
    </aside>
  </div>
}
