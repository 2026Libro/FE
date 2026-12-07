import { useState } from 'react'
import { badgeLabel, identificationLabel, identificationStatusLabel, confidenceLabel, type Detection } from './recognition'
import { recognitionApi } from './recognitionApi'
import { connectionProblem, recognitionSource } from './recognitionConnection'
import './recognition.css'
import { CapturedImage } from './RecognitionShared'
import { useQuery } from './useRecognitionQuery'
import TemporaryRecognitionResults from './TemporaryRecognitionResults'

const sessionLabels = { processing: '분석 중', completed: '분석 완료', failed: '분석 실패', incomplete: '스캔 미완료' }
const initialSource = recognitionSource(import.meta.env.VITE_RECOGNITION_API_URL)
const stamp = (value: string) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
export default function RecognitionPanel() {
  const [connectionMode, setConnectionMode] = useState<'ai' | 'backend'>(initialSource.baseUrl ? 'backend' : 'ai')
  const [source, setSource] = useState(() => ({ ...initialSource }))
  const [draftUrl, setDraftUrl] = useState(initialSource.baseUrl)
  const [draftApiKey, setDraftApiKey] = useState('')
  const [addressError, setAddressError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [catalogueRefresh, setCatalogueRefresh] = useState(0)
  const [shelfId, setShelfId] = useState('')
  const [cellId, setCellId] = useState('')
  const [sessionId, setSessionId] = useState('')
  const [filter, setFilter] = useState('all')
  const [selection, setSelection] = useState({ scope: '', id: '' })
  const configurationError = source.baseUrl ? connectionProblem(source.baseUrl, window.location.origin) : undefined
  const configured = !!source.baseUrl && !configurationError
  const sourceKey = JSON.stringify([source, catalogueRefresh, connectionMode])
  const loadShelves = (signal: AbortSignal) => recognitionApi.shelves(source, signal)
  const shelves = useQuery(sourceKey, configured && connectionMode === 'backend', loadShelves)
  const shelfSummary = shelves.data?.find(item => item.id === shelfId) ?? shelves.data?.[0]
  const shelfKey = JSON.stringify([sourceKey, shelfSummary?.id])
  const loadShelf = (signal: AbortSignal) => recognitionApi.shelf(source, shelfSummary!.id, signal)
  const shelfDetail = useQuery(shelfKey, !!shelfSummary, loadShelf)
  const shelf = shelfDetail.data
  const cell = shelf?.cells.find(item => item.id === cellId) ?? shelf?.cells[0]
  const sessionsKey = JSON.stringify([sourceKey, shelf?.id])
  const loadSessions = (signal: AbortSignal) => recognitionApi.sessions(source, shelf!.id, cell!.id, signal)
  const sessions = useQuery(sessionsKey, !!shelf && !!cell, loadSessions)
  const session = sessions.data?.find(item => item.id === sessionId) ?? sessions.data?.[0]
  const scopeKey = JSON.stringify([sessionsKey, session?.id, cell?.id])
  const resultKey = JSON.stringify([scopeKey, refresh])
  const loadResult = (signal: AbortSignal) => recognitionApi.result(source, session!.id, signal, cell!.id)
  const result = useQuery(resultKey, !!session && !!cell, loadResult)
  const detections = result.data?.detections ?? []
  const statusOf = (item: Detection) => item.identificationStatus ?? 'unknown'
  const visible = detections.filter(item => filter === 'all' || statusOf(item) === filter)
  const filters = ['all', 'IDENTIFIED', 'CANDIDATE_ONLY', 'UNCERTAIN', 'UNREGISTERED', 'FAILED', 'unknown']
  const selected = visible.find(item => selection.scope === scopeKey && item.id === selection.id) ?? visible[0]
  const select = (id: string) => setSelection({ scope: scopeKey, id })
  const detailKey = JSON.stringify([resultKey, selected?.id])
  const loadDetail = (signal: AbortSignal) => recognitionApi.observation(source, session!.id, cell!.id, selected!, signal)
  const detail = useQuery(detailKey, !!selected && !!session && !!cell, loadDetail)
  const selectedDetail = detail.data
  const error = shelves.error ?? shelfDetail.error ?? sessions.error ?? result.error
  const errorStage = shelves.error ? '서가 목록 조회' : shelfDetail.error ? '서가 상세 조회' : sessions.error ? '스캔 기록 조회' : '인식 결과 조회'
  const loading = shelves.state === 'loading' || shelfDetail.state === 'loading' || (!!cell && sessions.state === 'loading') || (!!session && result.state === 'loading')
  const loadingLabel = shelves.state === 'loading' ? '서가 목록을 불러오는 중입니다…' : sessions.state === 'loading' ? '스캔 세션을 불러오는 중입니다…' : 'AI 인식 결과를 불러오는 중입니다…'
  const refreshCurrent = () => {
    setCatalogueRefresh(value => value + 1)
    setRefresh(value => value + 1)
  }
  return <section className="ai-page" aria-label="AI 인식 결과 확인">
    {connectionMode === 'backend' && <div className={`ai-connection ${configurationError || error ? 'ai-connection-error' : ''}`} role="status"><span className="ai-connection-dot" /><div><strong>{!configured ? '서버 연결 대기' : error ? '서버 조회 실패' : loading ? '서버에서 자료를 불러오는 중' : '서버 연결 정상'}</strong><p>{configurationError || (!configured ? 'API 기본 주소를 입력하고 주소 적용을 누르면 조회를 시작합니다.' : error ? `${errorStage} 중 문제가 발생했습니다. 아래 원인을 확인하세요.` : '적용한 서버에서 자료를 조회합니다. 서가와 촬영 기록을 선택해 결과를 확인하세요.')}</p></div></div>}
    <section className="flow-card">
      <div className="flow-card-head"><div><h2>서버 연결</h2><p>{connectionMode === 'ai' ? '임시 AI 서버의 촬영 세션과 이미지를 조회합니다.' : '기존 BE 서버의 서가별 인식 결과를 조회합니다.'}</p></div><button className="back-button" disabled={!configured || loading} onClick={refreshCurrent}>{loading ? '조회 중…' : '결과 새로고침'}</button></div>
      <div className="ai-controls"><label className="flow-field">연동 방식<select value={connectionMode} onChange={event => { setConnectionMode(event.target.value as 'ai' | 'backend'); setShelfId(''); setCellId(''); setSessionId(''); setSelection({ scope: '', id: '' }); setFilter('all') }}><option value="ai">AI 임시 서버 · 촬영 이미지 조회</option><option value="backend">기존 BE · 인식 결과 조회</option></select></label></div>
      <div className="ai-controls"><form className="ai-endpoint" onSubmit={event => {
        event.preventDefault()
        const next = recognitionSource(draftUrl)
        next.apiKey = draftApiKey.trim() || undefined
        const problem = connectionProblem(next.baseUrl, window.location.origin)
        if (problem) { setAddressError('API 주소를 확인하세요. /api 또는 https://서버주소 형식으로 입력하고, 인증정보·쿼리·해시는 포함하지 마세요.'); return }
        setAddressError('')
        setSource(next)
        setDraftUrl(next.baseUrl)
        setShelfId(''); setCellId(''); setSessionId(''); setFilter('all'); setSelection({ scope: '', id: '' })
        setCatalogueRefresh(value => value + 1)
        setRefresh(value => value + 1)
      }}><label className="flow-field">API 기본 주소<input type="text" required autoComplete="off" spellCheck={false} placeholder="/api 또는 https://서버주소" value={draftUrl} aria-invalid={!!addressError} aria-describedby="ai-address-note" onChange={event => { setDraftUrl(event.target.value); setAddressError('') }} /></label><label className="flow-field">API 키 · 필요한 경우 입력<input type="password" autoComplete="off" spellCheck={false} placeholder="X-API-Key" value={draftApiKey} onChange={event => setDraftApiKey(event.target.value)} /></label><button className="back-button" type="submit">주소 적용</button></form></div>
      <p id="ai-address-note" className="ai-source-note" role={addressError ? 'alert' : 'status'}>{addressError || (draftUrl.trim() !== source.baseUrl || draftApiKey.trim() !== (source.apiKey ?? '') ? '연결 설정 변경사항이 아직 적용되지 않았습니다. 주소 적용을 눌러주세요.' : configured ? '주소가 적용되었습니다. 화면에서 변경한 주소와 API 키는 현재 화면에서만 사용하며 저장하지 않습니다.' : '연결할 서버 주소를 직접 입력하세요. 인증이 필요한 서버는 API 키도 입력하세요.')}</p>
      {connectionMode === 'backend' && <div className="ai-controls">
        <label className="flow-field">서가<select disabled={!shelves.data?.length} value={shelfSummary?.id ?? ''} onChange={e => { setShelfId(e.target.value); setCellId(''); setSessionId('') }}><option value="" disabled>서가 선택</option>{shelves.data?.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <label className="flow-field">칸<select disabled={!shelf?.cells.length} value={cell?.id ?? ''} onChange={e => setCellId(e.target.value)}><option value="" disabled>칸 선택</option>{shelf?.cells.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <label className="flow-field">스캔 세션 · KST<select disabled={!sessions.data?.length} value={session?.id ?? ''} onChange={e => setSessionId(e.target.value)}><option value="" disabled>세션 선택</option>{sessions.data?.map(item => <option key={item.id} value={item.id}>{stamp(item.capturedAt)} · {item.id} · {sessionLabels[item.state]}</option>)}</select></label>
      </div>}
    </section>
    {!configured ? <div className="ai-empty"><h3>조회할 서버 주소를 입력하세요</h3><p>위의 API 기본 주소에 서버 주소를 입력하고 주소 적용을 누르세요.</p></div> : connectionMode === 'ai' ? <TemporaryRecognitionResults key={JSON.stringify(source)} source={source} refresh={catalogueRefresh} /> : error ? <div className="ai-empty" role="alert"><h3>{errorStage} 실패</h3><p>{error}</p><button className="back-button" onClick={refreshCurrent}>다시 조회</button></div> : loading ? <p className="ai-empty" role="status">{loadingLabel}</p> : !shelf ? <p className="ai-empty">조회할 서가가 없습니다.</p> : !cell ? <p className="ai-empty">선택한 서가에 등록된 칸이 없습니다.</p> : !session ? <p className="ai-empty">선택한 서가에 저장된 스캔 기록이 없습니다.</p> : result.data && <>
      <div className="ai-summary"><div><strong>{sessionLabels[session.state]}</strong><small>{session.id} · 촬영 {stamp(session.capturedAt)} KST</small></div><div className="ai-summary-meta"><span>검출 {detections.length}건 · 서버 저장 결과</span>{result.receivedAt && <small>마지막 조회 {stamp(new Date(result.receivedAt).toISOString())} KST</small>}</div></div>
      <div className="ai-filters" role="group" aria-label="인식 상태 필터">{filters.map(status => <button key={status} className={`back-button ${filter === status ? 'active' : ''}`} aria-pressed={filter === status} onClick={() => setFilter(status)}>{status === 'all' ? '전체' : identificationStatusLabel(status)} <b>{detections.filter(item => status === 'all' || statusOf(item) === status).length}</b></button>)}</div>
      <div className="ai-grid"><section className="flow-card"><div className="flow-card-head"><div><h2>촬영 이미지 · 책등 검출</h2><p>선택한 스캔 기록의 촬영 이미지입니다.</p></div></div>{result.data.images ? result.data.images.length ? result.data.images.map((image, index) => <div key={`${resultKey}-${image.id}`}><p className="ai-source-note">이미지 {index + 1}</p><CapturedImage connection={source} result={{ ...result.data!, image }} visible={visible.filter(item => item.imageId === image.id)} selected={selected?.id} select={select} /></div>) : <p className="ai-empty">제공된 촬영 이미지가 없습니다. 목록에서 결과를 확인하세요.</p> : <CapturedImage connection={source} key={resultKey} result={result.data} visible={visible} selected={selected?.id} select={select} />}
        {!detections.length && <p className="ai-empty">{session.state === 'processing' ? '분석 중입니다. 잠시 후 결과를 새로고침하세요.' : session.state === 'failed' ? '세션 분석에 실패했습니다. BE의 처리 상태를 확인하세요.' : '이 세션의 책등 검출 결과가 없습니다.'}</p>}
        {!!detections.length && !visible.length && <div className="ai-empty"><p>선택한 인식 상태의 결과가 없습니다.</p><button className="back-button" onClick={() => setFilter('all')}>전체 결과 보기</button></div>}
        <div className="ai-results">{visible.map(item => <button className={`ai-result ${selected?.id === item.id ? 'selected' : ''}`} aria-pressed={selected?.id === item.id} key={item.id} onClick={() => select(item.id)}><span className="ai-result-number">{detections.indexOf(item) + 1}</span><div><strong>{item.catalogTitle || item.ocr.title || '제목 미제공'}{item.inferred && ' · 추정'}</strong><small>{item.id}{!item.bbox && ' · 검출 좌표 미제공/유효하지 않음'}</small><small>인식 상태: {identificationLabel(item)}</small>{source.mode === 'http' && <small>대표 판정: {badgeLabel(item.badge)}</small>}</div><span className={`ai-badge ai-${item.status}`}>{identificationLabel(item)}</span></button>)}</div>
      </section><section className="flow-card ai-detail" aria-label="선택한 책등 상세 결과" aria-live="polite"><div className="flow-card-head"><div><h2>책등 상세 결과</h2><p>{selected?.id ?? '결과를 선택하세요.'}{selected?.inferred && ' · 추정'}</p></div>{selected && <span className={`ai-badge ai-${selected.status}`}>{identificationLabel(selected)}</span>}</div>{detail.state === 'loading' ? <p role="status" className="ai-empty">관측 상세를 불러오는 중입니다…</p> : detail.error ? <div role="alert" className="ai-empty"><p>{detail.error}</p><button className="back-button" onClick={() => setRefresh(value => value + 1)}>상세 다시 조회</button></div> : selected && selectedDetail ? <>
        <div className="ai-detail-section"><dl><dt>인식 상태</dt><dd>{identificationLabel(selected)}</dd><dt>대표 판정</dt><dd>{badgeLabel(selected.badge)}</dd><dt>추정 여부</dt><dd>{selected.inferred ? '추정' : '추정 아님'}</dd></dl></div>
        <div className="ai-detail-section"><h3>도서명{selectedDetail.inferred && ' · 추정'}</h3><p>{selectedDetail.catalogTitle || selectedDetail.match?.title || selectedDetail.ocr.title || '제공되지 않음'}</p>{selectedDetail.catalogTitle && <small>서버의 매칭·추정 결과입니다. OCR 원문은 아래에 별도로 표시합니다.</small>}</div>
        <div className="ai-detail-section"><h3>OCR 인식 원문</h3><dl><dt>인식된 책 제목</dt><dd>{selectedDetail.ocr.title || '구조화된 OCR 제목 미제공'}</dd><dt>인식된 청구기호</dt><dd>{selectedDetail.ocr.callNumber || '제공되지 않음'}</dd></dl><pre>{selectedDetail.ocr.rawText || 'OCR 원문이 제공되지 않았습니다.'}</pre><h3>원문 조각</h3>{selectedDetail.fragments?.length ? <ul>{selectedDetail.fragments.map((fragment, index) => <li key={index}>{fragment}</li>)}</ul> : <p>제공되지 않음</p>}</div>
        <div className="ai-detail-section"><h3>DB 매칭 도서 정보</h3>{selectedDetail.match ? <dl><dt>도서/복본 ID</dt><dd>{selectedDetail.match.bookId}</dd><dt>DB 도서명</dt><dd>{selectedDetail.match.title}</dd><dt>DB 청구기호</dt><dd>{selectedDetail.match.callNumber || '제공되지 않음'}</dd></dl> : <p>확정된 복본이 없습니다.</p>}<dl><dt>도서 식별 신뢰도</dt><dd>{confidenceLabel(selectedDetail.confidence)}</dd><dt>매칭 방식</dt><dd>{selectedDetail.matchMethod || '제공되지 않음'}</dd></dl>{!!selectedDetail.candidates?.length && <><h3>매칭 후보</h3><ul>{selectedDetail.candidates.map(candidate => <li key={candidate.bookId}>{candidate.bookId} · {confidenceLabel(candidate.score)}</li>)}</ul></>}{selected.status === 'uncertain' && <p>불확실한 매칭 후보입니다. OCR 원문과 장서 정보를 대조하세요.</p>}</div>
        <div className="ai-detail-section"><h3>원본 이미지 좌표</h3><p>{selected.bbox ? `x ${selected.bbox.x}, y ${selected.bbox.y}, 너비 ${selected.bbox.width}, 높이 ${selected.bbox.height} px` : '검출 좌표가 없거나 유효하지 않습니다.'}</p><small>위치 판정과 관리자 처리 상태는 서가 점검 화면에서 별도로 확인하세요.</small></div>
      </> : <p className="ai-empty">선택할 책등 결과가 없습니다.</p>}</section></div>
    </>}
  </section>
}
