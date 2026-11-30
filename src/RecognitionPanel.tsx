import { useEffect, useEffectEvent, useState } from 'react'
import { badgeLabel, identificationLabel, identificationStatusLabel, boxPercent, confidenceLabel, statusLabels, type Detection, type RecognitionResult, type RecognitionStatus } from './recognition'
import { recognitionApi, type Source } from './recognitionApi'
import './recognition.css'
import { provisionalShelfLevels } from './shelfClassification'

type Query<T> = { key: string; state: 'idle' | 'loading' | 'ready' | 'error'; data?: T; error?: string; receivedAt?: number }
function useQuery<T>(key: string, enabled: boolean, load: (signal: AbortSignal) => Promise<T>): Query<T> {
  const [query, setQuery] = useState<Query<T>>({ key: '', state: 'loading' })
  const run = useEffectEvent(load)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let active = true
    const timeout = window.setTimeout(() => {
      active = false
      controller.abort()
      setQuery({ key, state: 'error', error: '조회 시간이 초과되었습니다. 다시 조회하세요.' })
    }, 15000)
    run(controller.signal).then(data => {
      if (active) setQuery({ key, state: 'ready', data, receivedAt: Date.now() })
    }).catch((error: unknown) => {
      if (active) setQuery({ key, state: 'error', error: error instanceof Error ? error.message : '조회 중 오류가 발생했습니다.' })
    }).finally(() => window.clearTimeout(timeout))
    return () => { active = false; controller.abort(); window.clearTimeout(timeout) }
  }, [key, enabled])
  // Hide the previous scope immediately, before effect cleanup or the next response.
  return !enabled ? { key, state: 'idle' } : query.key === key ? query : { key, state: 'loading' }
}
function CapturedImage({ result, visible, selected, select }: { result: RecognitionResult; visible: Detection[]; selected?: string; select: (id: string) => void }) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [mismatch, setMismatch] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [natural, setNatural] = useState({ width: 0, height: 0 })
  const image = result.image && { ...result.image, width: result.image.width || natural.width, height: result.image.height || natural.height }
  if (!image) return <p className="ai-empty">제공된 촬영 이미지가 없습니다. 목록에서 결과를 확인하세요.</p>
  return <figure className="ai-figure">
    {state === 'loading' && <p role="status">촬영 이미지를 불러오는 중입니다…</p>}
    {state === 'error' && <div className="ai-empty" role="alert">이미지를 불러오지 못했습니다. 목록에서 상세 결과를 확인할 수 있습니다.<p><button className="back-button" onClick={() => { setState('loading'); setMismatch(false); setAttempt(value => value + 1) }}>이미지 다시 불러오기</button></p></div>}
    <div className="ai-image" style={{ display: state === 'error' ? 'none' : undefined, aspectRatio: `${image.width} / ${image.height}` }}>
      <img key={attempt} src={image.url} alt="선택한 스캔 세션의 서가 촬영 이미지" onError={() => setState('error')} onLoad={e => { const { naturalWidth: width, naturalHeight: height } = e.currentTarget; setNatural({ width, height }); setState('ready'); setMismatch((!!result.image?.width && width !== result.image.width) || (!!result.image?.height && height !== result.image.height)) }} />
      {state === 'ready' && !mismatch && visible.map(detection => {
        const style = boxPercent(detection.bbox, image)
        const ordinal = result.detections.indexOf(detection) + 1
        return style && <button key={detection.id} style={style} className={`ai-box ai-${detection.status} ${selected === detection.id ? 'selected' : ''}`} aria-label={`책등 ${ordinal} · ${statusLabels[detection.status]} · ${detection.ocr.title || '인식된 제목 없음'}`} aria-pressed={selected === detection.id} onClick={() => select(detection.id)}><span>{ordinal}</span></button>
      })}
    </div>
    <figcaption>{image.width} × {image.height} 원본 좌표 기준 · 박스 또는 결과 목록을 선택하세요.</figcaption>
    {mismatch && <p role="alert">실제 이미지 크기와 API의 원본 크기가 달라 검출 영역을 표시하지 않습니다.</p>}
  </figure>
}
const sessionLabels = { processing: '분석 중', completed: '분석 완료', failed: '분석 실패', incomplete: '스캔 미완료' }
const stamp = (value: string) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
export default function RecognitionPanel() {
  const [source, setSource] = useState<Source>({ mode: 'sample', baseUrl: '', scenario: 'normal' })
  const [draftUrl, setDraftUrl] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [catalogueRefresh, setCatalogueRefresh] = useState(0)
  const [shelfId, setShelfId] = useState('')
  const [cellId, setCellId] = useState('')
  const [sessionId, setSessionId] = useState('')
  const [filter, setFilter] = useState('all')
  const [selection, setSelection] = useState({ scope: '', id: '' })
  const configured = source.mode === 'sample' || !!source.baseUrl.trim()
  const sourceKey = JSON.stringify([source, catalogueRefresh])
  const loadShelves = (signal: AbortSignal) => recognitionApi.shelves(source, signal)
  const shelves = useQuery(sourceKey, configured, loadShelves)
  const shelfSummary = shelves.data?.find(item => item.id === shelfId) ?? shelves.data?.[0]
  const shelfKey = JSON.stringify([sourceKey, shelfSummary?.id])
  const loadShelf = (signal: AbortSignal) => recognitionApi.shelf(source, shelfSummary!.id, signal)
  const shelfDetail = useQuery(shelfKey, source.mode === 'http' && !!shelfSummary, loadShelf)
  const shelf = source.mode === 'http' ? shelfDetail.data : shelfSummary
  const cell = shelf?.cells.find(item => item.id === cellId) ?? shelf?.cells[0]
  const sessionsKey = JSON.stringify([sourceKey, shelf?.id, source.mode === 'sample' ? cell?.id : null])
  const loadSessions = (signal: AbortSignal) => recognitionApi.sessions(source, shelf!.id, cell!.id, signal)
  const sessions = useQuery(sessionsKey, !!shelf && !!cell, loadSessions)
  const session = sessions.data?.find(item => item.id === sessionId) ?? sessions.data?.[0]
  const scopeKey = JSON.stringify([sessionsKey, session?.id, cell?.id])
  const resultKey = JSON.stringify([scopeKey, refresh])
  const loadResult = (signal: AbortSignal) => recognitionApi.result(source, session!.id, signal, cell!.id)
  const result = useQuery(resultKey, !!session && !!cell, loadResult)
  const detections = result.data?.detections ?? []
  const statusOf = (item: Detection) => source.mode === 'http' ? item.identificationStatus ?? 'unknown' : item.status
  const visible = detections.filter(item => filter === 'all' || statusOf(item) === filter)
  const filters = source.mode === 'http' ? ['all', 'IDENTIFIED', 'CANDIDATE_ONLY', 'UNCERTAIN', 'UNREGISTERED', 'FAILED', 'unknown'] : ['all', 'success', 'uncertain', 'failed']
  const selected = visible.find(item => selection.scope === scopeKey && item.id === selection.id) ?? visible[0]
  const select = (id: string) => setSelection({ scope: scopeKey, id })
  const detailKey = JSON.stringify([resultKey, selected?.id])
  const loadDetail = (signal: AbortSignal) => recognitionApi.observation(source, session!.id, cell!.id, selected!, signal)
  const detail = useQuery(detailKey, !!selected && !!session && !!cell, loadDetail)
  const selectedDetail = detail.data
  const error = shelves.error ?? shelfDetail.error ?? sessions.error ?? result.error
  const loading = shelves.state === 'loading' || shelfDetail.state === 'loading' || (!!cell && sessions.state === 'loading') || (!!session && result.state === 'loading')
  const loadingLabel = shelves.state === 'loading' ? '서가 목록을 불러오는 중입니다…' : sessions.state === 'loading' ? '스캔 세션을 불러오는 중입니다…' : 'AI 인식 결과를 불러오는 중입니다…'
  const refreshCurrent = () => {
    if (shelves.error || shelfDetail.error || sessions.error) setCatalogueRefresh(value => value + 1)
    setRefresh(value => value + 1)
  }
  return <section className="ai-page" aria-label="AI 인식 결과 확인">
    <div className="hint-banner"><strong>{source.mode === 'sample' ? '샘플 모드 · 실제 AI/BE 연결 없음' : 'HTTP 조회 모드 · 테스트 서버 API'}</strong><p>OCR 원문과 장서 DB 매칭 정보를 나누어 표시합니다. 인식 상태와 서버의 대표 판정은 각각 표시합니다.</p></div>
    <section className="flow-card">
      <div className="flow-card-head"><div><h2>조회 조건</h2><p>서가와 칸을 선택한 뒤 스캔 세션별 결과를 확인하세요.</p></div><button className="back-button" disabled={!configured || loading} onClick={refreshCurrent}>{loading ? '조회 중…' : '결과 새로고침'}</button></div>
      <div className="ai-controls">
        <label className="flow-field">데이터 소스<select value={source.mode} onChange={e => { setSource({ ...source, mode: e.target.value as Source['mode'] }); setShelfId(''); setCellId(''); setSessionId(''); setFilter('all') }}><option value="sample">샘플 데이터</option><option value="http">BE HTTP 연결</option></select></label>
        {source.mode === 'sample' ? <label className="flow-field">샘플 시나리오<select value={source.scenario} onChange={e => setSource({ ...source, scenario: e.target.value as Source['scenario'] })}><option value="normal">기본 · 이전 세션은 결과 없음</option><option value="empty">조회할 서가 없음</option><option value="image-error">이미지 로딩 실패</option><option value="error">API 조회 오류</option></select></label> : <form className="ai-endpoint" onSubmit={e => { e.preventDefault(); setSource({ ...source, baseUrl: draftUrl.trim() }); setRefresh(value => value + 1) }}><label className="flow-field">API 기본 주소<input type="text" placeholder="/api 또는 https://서버주소/api" value={draftUrl} onChange={e => setDraftUrl(e.target.value)} /></label><button className="back-button">주소 적용</button></form>}
      </div>
      {source.mode === 'http' && <p className="ai-source-note" role="status">{draftUrl.trim() !== source.baseUrl ? '주소 변경사항이 아직 적용되지 않았습니다. ‘주소 적용’을 눌러주세요.' : configured ? '주소가 적용되었습니다. 조회 결과는 서버 응답 기준이며 실제 AI·로봇 통합 검증과는 별개입니다.' : '주소를 적용하기 전에는 서버에 요청하지 않습니다.'}</p>}
      <div className="ai-controls">
        <label className="flow-field">서가<select disabled={!shelves.data?.length} value={shelfSummary?.id ?? ''} onChange={e => { setShelfId(e.target.value); setCellId(''); setSessionId('') }}><option value="" disabled>서가 선택</option>{shelves.data?.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <label className="flow-field">칸<select disabled={!shelf?.cells.length} value={cell?.id ?? ''} onChange={e => { setCellId(e.target.value); if (source.mode === 'sample') setSessionId('') }}><option value="" disabled>칸 선택</option>{shelf?.cells.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <label className="flow-field">스캔 세션 · KST<select disabled={!sessions.data?.length} value={session?.id ?? ''} onChange={e => setSessionId(e.target.value)}><option value="" disabled>세션 선택</option>{sessions.data?.map(item => <option key={item.id} value={item.id}>{stamp(item.capturedAt)} · {item.id} · {sessionLabels[item.state]}</option>)}</select></label>
      </div>
      {source.mode === 'sample' && <p className="ai-source-note">맨 아래가 1단입니다. 현재는 단마다 칸 하나를 둔 임시 {provisionalShelfLevels}단 샘플이며, 실제 총 단수와 단별 칸 수는 미확정입니다.</p>}
    </section>
    {!configured ? <div className="ai-empty"><h3>조회할 BE 주소를 입력하세요</h3><p>API 기본 주소를 입력하고 ‘주소 적용’을 누르면 조회를 시작합니다.<br />실제 서버와 사용할 API 규격은 BE 담당자와 먼저 확인하세요.</p></div> : error ? <div className="ai-empty" role="alert"><h3>결과 조회 오류</h3><p>{error}</p><button className="back-button" onClick={refreshCurrent}>다시 조회</button></div> : loading ? <p className="ai-empty" role="status">{loadingLabel}</p> : !shelf ? <p className="ai-empty">조회할 서가가 없습니다.</p> : !cell ? <p className="ai-empty">선택한 서가에 등록된 칸이 없습니다.</p> : !session ? <p className="ai-empty">이 칸의 스캔 세션이 없습니다.</p> : result.data && <>
      <div className="ai-summary"><div><strong>{sessionLabels[session.state]}</strong><small>{session.id} · 촬영 {stamp(session.capturedAt)} KST</small></div><div className="ai-summary-meta"><span>검출 {detections.length}건 · {source.mode === 'sample' ? '가상 결과' : 'HTTP 응답 결과'}</span>{result.receivedAt && <small>마지막 조회 {stamp(new Date(result.receivedAt).toISOString())} KST</small>}</div></div>
      <div className="ai-filters" role="group" aria-label="인식 상태 필터">{filters.map(status => <button key={status} className={`back-button ${filter === status ? 'active' : ''}`} aria-pressed={filter === status} onClick={() => setFilter(status)}>{status === 'all' ? '전체' : source.mode === 'http' ? identificationStatusLabel(status) : statusLabels[status as RecognitionStatus]} <b>{detections.filter(item => status === 'all' || statusOf(item) === status).length}</b></button>)}</div>
      <div className="ai-grid"><section className="flow-card"><div className="flow-card-head"><div><h2>촬영 이미지 · 책등 검출</h2><p>{source.mode === 'sample' ? '실제 촬영물이 아닌 시연 이미지입니다.' : '선택한 세션에서 제공된 이미지입니다.'}</p></div></div>{result.data.images ? result.data.images.length ? result.data.images.map((image, index) => <div key={`${resultKey}-${image.id}`}><p className="ai-source-note">이미지 {index + 1}</p><CapturedImage result={{ ...result.data!, image }} visible={visible.filter(item => item.imageId === image.id)} selected={selected?.id} select={select} /></div>) : <p className="ai-empty">제공된 촬영 이미지가 없습니다. 목록에서 결과를 확인하세요.</p> : <CapturedImage key={resultKey} result={result.data} visible={visible} selected={selected?.id} select={select} />}
        {!detections.length && <p className="ai-empty">{session.state === 'processing' ? '분석 중입니다. 잠시 후 결과를 새로고침하세요.' : session.state === 'failed' ? '세션 분석에 실패했습니다. BE의 처리 상태를 확인하세요.' : '이 세션의 책등 검출 결과가 없습니다.'}</p>}
        {!!detections.length && !visible.length && <div className="ai-empty"><p>선택한 인식 상태의 결과가 없습니다.</p><button className="back-button" onClick={() => setFilter('all')}>전체 결과 보기</button></div>}
        <div className="ai-results">{visible.map(item => <button className={`ai-result ${selected?.id === item.id ? 'selected' : ''}`} aria-pressed={selected?.id === item.id} key={item.id} onClick={() => select(item.id)}><span className="ai-result-number">{detections.indexOf(item) + 1}</span><div><strong>{item.catalogTitle || item.ocr.title || '제목 미제공'}{item.inferred && ' · 추정'}</strong><small>{item.id}{!item.bbox && ' · 검출 좌표 미제공/유효하지 않음'}</small><small>인식 상태: {identificationLabel(item)}</small>{source.mode === 'http' && <small>대표 판정: {badgeLabel(item.badge)}</small>}</div><span className={`ai-badge ai-${item.status}`}>{identificationLabel(item)}</span></button>)}</div>
      </section><section className="flow-card ai-detail" aria-label="선택한 책등 상세 결과" aria-live="polite"><div className="flow-card-head"><div><h2>책등 상세 결과</h2><p>{selected?.id ?? '결과를 선택하세요.'}{selected?.inferred && ' · 추정'}</p></div>{selected && <span className={`ai-badge ai-${selected.status}`}>{identificationLabel(selected)}</span>}</div>{detail.state === 'loading' ? <p role="status" className="ai-empty">관측 상세를 불러오는 중입니다…</p> : detail.error ? <div role="alert" className="ai-empty"><p>{detail.error}</p><button className="back-button" onClick={() => setRefresh(value => value + 1)}>상세 다시 조회</button></div> : selected && selectedDetail ? <>
        {source.mode === 'http' && <div className="ai-detail-section"><dl><dt>인식 상태</dt><dd>{identificationLabel(selected)}</dd><dt>대표 판정</dt><dd>{badgeLabel(selected.badge)}</dd><dt>추정 여부</dt><dd>{selected.inferred ? '추정' : '추정 아님'}</dd></dl></div>}
        <div className="ai-detail-section"><h3>도서명{selectedDetail.inferred && ' · 추정'}</h3><p>{selectedDetail.catalogTitle || selectedDetail.match?.title || selectedDetail.ocr.title || '제공되지 않음'}</p>{selectedDetail.catalogTitle && <small>서버의 매칭·추정 결과입니다. OCR 원문은 아래에 별도로 표시합니다.</small>}</div>
        <div className="ai-detail-section"><h3>OCR 인식 원문</h3><dl><dt>인식된 책 제목</dt><dd>{selectedDetail.ocr.title || '구조화된 OCR 제목 미제공'}</dd><dt>인식된 청구기호</dt><dd>{selectedDetail.ocr.callNumber || '제공되지 않음'}</dd></dl><pre>{selectedDetail.ocr.rawText || 'OCR 원문이 제공되지 않았습니다.'}</pre><h3>원문 조각</h3>{selectedDetail.fragments?.length ? <ul>{selectedDetail.fragments.map((fragment, index) => <li key={index}>{fragment}</li>)}</ul> : <p>제공되지 않음</p>}</div>
        <div className="ai-detail-section"><h3>DB 매칭 도서 정보</h3>{selectedDetail.match ? <dl><dt>도서/복본 ID</dt><dd>{selectedDetail.match.bookId}</dd><dt>DB 도서명</dt><dd>{selectedDetail.match.title}</dd><dt>DB 청구기호</dt><dd>{selectedDetail.match.callNumber || '제공되지 않음'}</dd></dl> : <p>확정된 복본이 없습니다.</p>}<dl><dt>도서 식별 신뢰도</dt><dd>{confidenceLabel(selectedDetail.confidence)}</dd><dt>매칭 방식</dt><dd>{selectedDetail.matchMethod || '제공되지 않음'}</dd></dl>{!!selectedDetail.candidates?.length && <><h3>매칭 후보</h3><ul>{selectedDetail.candidates.map(candidate => <li key={candidate.bookId}>{candidate.bookId} · {confidenceLabel(candidate.score)}</li>)}</ul></>}{selected.status === 'uncertain' && <p>불확실한 매칭 후보입니다. OCR 원문과 장서 정보를 대조하세요.</p>}</div>
        <div className="ai-detail-section"><h3>원본 이미지 좌표</h3><p>{selected.bbox ? `x ${selected.bbox.x}, y ${selected.bbox.y}, 너비 ${selected.bbox.width}, 높이 ${selected.bbox.height} px` : '검출 좌표가 없거나 유효하지 않습니다.'}</p><small>위치 판정과 관리자 처리 상태는 서가 점검 화면에서 별도로 확인하세요.</small></div>
      </> : <p className="ai-empty">선택할 책등 결과가 없습니다.</p>}</section></div>
    </>}
  </section>
}
