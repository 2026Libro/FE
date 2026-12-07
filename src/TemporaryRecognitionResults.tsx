import { useState } from 'react'
import TemporaryAnalysisResults from './TemporaryAnalysisResults'
import RecaptureWorkspace from './RecaptureWorkspace'
import { useQuery } from './useRecognitionQuery'
import { useLiveQuery } from './useAnalysisPolling'
import { temporaryRecognitionApi, type CaptureAnalysis, type CaptureImage } from './temporaryRecognitionApi'
import { recognitionApi, type Source } from './recognitionApi'

const statusLabels: Record<CaptureImage['status'], string> = { PENDING: '분석 대기', PROCESSING: '분석 중', DONE: '분석 완료', FAILED: '분석 실패' }
const sessionLabels: Record<string, string> = { IN_PROGRESS: '촬영 중', COMPLETED: '촬영 완료', INCOMPLETE: '촬영 미완료' }
const stamp = (value: string | null) => value ? new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' }).format(new Date(value)) : '미제공'

export default function TemporaryRecognitionResults({ source, refresh }: { source: Source; refresh: number }) {
  const [retry, setRetry] = useState(0)
  const [sessionId, setSessionId] = useState('')
  const [shelfId, setShelfId] = useState('')
  const [imageId, setImageId] = useState({ session: '', id: '' })
  const [analysisSnapshots, setAnalysisSnapshots] = useState<Record<string, { scope: string; data: CaptureAnalysis }>>({})
  const key = JSON.stringify([source, refresh, retry])
  const shelves = useQuery(key, true, signal => recognitionApi.shelves(source, signal))
  const shelfDetail = useQuery(JSON.stringify([key, shelfId]), !!shelfId, signal => recognitionApi.shelf(source, shelfId, signal))
  const sessions = useQuery(key, true, signal => temporaryRecognitionApi.sessions(source, signal))
  const sessionList = sessions.data?.filter(item => !shelfId || item.shelfId === shelfId)
  const session = sessionList?.find(item => item.id === sessionId) ?? sessionList?.[0]
  const sessionKey = JSON.stringify([key, session?.id])
  const sessionDetail = useQuery(sessionKey, !!session, signal => temporaryRecognitionApi.session(source, session!.id, signal))
  const images = useLiveQuery(sessionKey, !!session, signal => temporaryRecognitionApi.images(source, session!.id, signal))
  const captureImages = images.data ?? []
  const selectedImage = images.data?.find(item => imageId.session === session?.id && item.id === imageId.id) ?? images.data?.[0]
  const imageKey = JSON.stringify([sessionKey, selectedImage?.id])
  const snapshot = selectedImage && analysisSnapshots[selectedImage.id]?.scope === sessionKey ? analysisSnapshots[selectedImage.id].data : undefined
  const terminalStatus = snapshot?.status === 'DONE' || snapshot?.status === 'FAILED' ? snapshot.status : ''
  const detail = useQuery(JSON.stringify([imageKey, terminalStatus]), !!session && !!selectedImage, signal => temporaryRecognitionApi.image(source, session!.id, selectedImage!.id, signal))
  const metadata = detail.data ?? selectedImage
  const image = metadata && (snapshot ? { ...metadata, status: snapshot.status, error: snapshot.error, bookCount: snapshot.result?.bookCount ?? null } : metadata)
  const currentSession = sessionDetail.data ?? session
  const error = sessions.error ?? (images.data ? undefined : images.error)
  const stage = sessions.error ? '촬영 세션 목록' : '촬영 이미지 목록'
  const reload = () => setRetry(value => value + 1)
  const statusOf = (item: CaptureImage) => analysisSnapshots[item.id]?.scope === sessionKey ? analysisSnapshots[item.id].data.status : item.status
  const pending = images.data?.filter(item => statusOf(item) === 'PENDING' || statusOf(item) === 'PROCESSING').length ?? 0
  const receiveAnalysis = (data: CaptureAnalysis) => {
    if (data.sessionId !== session?.id || !images.data?.some(item => item.id === data.imageId && item.sessionId === data.sessionId)) return
    setAnalysisSnapshots(previous => ({ ...previous, [data.imageId]: { scope: sessionKey, data } }))
  }
  return <div className="ai-page">
    <div className={`ai-connection ${error ? 'ai-connection-error' : ''}`} role="status"><span className="ai-connection-dot" /><div><strong>{error ? 'AI 서버 조회 실패' : sessions.state === 'loading' || images.state === 'loading' ? '촬영 자료를 불러오는 중' : 'AI 서버 촬영 자료 연결됨'}</strong><p>HW가 전송한 촬영 이미지와 OCR 처리 상태를 확인합니다. 분석이 완료되면 책등별 식별 후보와 서버 배치 판정을 확인할 수 있습니다.</p></div></div>
    <section className="flow-card"><div className="flow-card-head"><div><h2>촬영 세션</h2><p>가장 최근 촬영 기록을 자동 선택합니다. 시간은 KST 기준입니다.</p></div><button className="back-button" onClick={reload}>촬영 자료 새로고침</button></div><div className="ai-controls"><label className="flow-field">서가<select value={shelfId} onChange={event => { setShelfId(event.target.value); setSessionId('') }}><option value="">전체 서가</option>{shelves.data?.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><label className="flow-field">촬영 기록<select disabled={!sessionList?.length} value={session?.id ?? ''} onChange={event => setSessionId(event.target.value)}><option value="" disabled>촬영 기록 선택</option>{sessionList?.map(item => <option key={item.id} value={item.id}>{stamp(item.startedAt)} · {item.shelfId || '서가 미제공'} · {item.id}</option>)}</select></label></div>
      {shelves.error && <p className="ai-source-note" role="alert">서가 목록 조회 실패: {shelves.error} 촬영 세션은 계속 조회할 수 있습니다.</p>}
      {images.error && images.data && <p className="ai-source-note" role="alert">이미지 목록 자동 갱신 실패: {images.error} 기존 자료를 유지하며 다시 연결합니다.</p>}
      {shelfDetail.data && <p className="ai-source-note">등록된 칸: {shelfDetail.data.cells.map(item => item.id).join(', ') || '없음'}</p>}
      {shelfDetail.error && <p className="ai-source-note" role="alert">서가 상세 조회 실패: {shelfDetail.error}</p>}
      {currentSession && <div className="ai-session-facts"><div><small>서가</small><strong>{currentSession.shelfId || '미제공'}</strong></div><div><small>로봇</small><strong>{currentSession.robotId || '미제공'}</strong></div><div><small>촬영 상태</small><strong>{sessionLabels[currentSession.status] || currentSession.status}</strong></div><div><small>종료 시각 · KST</small><strong>{stamp(currentSession.finishedAt)}</strong></div></div>}
      {sessionDetail.error && <p className="ai-source-note" role="alert">세션 상세 조회 실패: {sessionDetail.error} 목록에서 받은 정보와 촬영 이미지는 계속 확인할 수 있습니다.</p>}
    </section>
    {error ? <div className="ai-empty" role="alert"><h3>{stage} 조회 실패</h3><p>{error}</p><button className="back-button" onClick={reload}>다시 조회</button></div> : sessions.state === 'loading' || images.state === 'loading' ? <p className="ai-empty" role="status">촬영 세션과 이미지를 불러오는 중입니다…</p> : !session ? <div className="ai-empty"><h3>촬영 세션이 없습니다</h3><p>HW에서 촬영 자료를 전송한 뒤 새로고침해 주세요.</p></div> : <>
      <div className="ai-summary"><div><strong>촬영 이미지 {captureImages.length}장</strong><small>분석 대기·진행 중 {pending}장 · 3초 간격으로 새 이미지와 분석 상태를 확인합니다.</small></div><div className="ai-summary-meta"><small>마지막 조회 {stamp(images.receivedAt ? new Date(images.receivedAt).toISOString() : null)} KST</small></div></div>
      <RecaptureWorkspace key={JSON.stringify([source, session.id])} source={source} scope={sessionKey} images={captureImages} selectedImage={image} onSelectImage={id => setImageId({ session: session.id, id })} onAnalysis={receiveAnalysis}>
      {image && captureImages.length > 0 ? <div className="ai-capture-grid"><section className="flow-card"><div className="flow-card-head"><div><h2>촬영 이미지 목록</h2><p>이미지를 선택하면 원본과 분석 상태를 확인합니다.</p></div></div><div className="ai-capture-list">{captureImages.map((item, index) => <button className={`ai-result ${image?.id === item.id ? 'selected' : ''}`} key={item.id} aria-pressed={image?.id === item.id} onClick={() => setImageId({ session: session.id, id: item.id })}><span className="ai-result-number">{index + 1}</span><div><strong>사진 {index + 1} · {item.slotId || '칸 정보 미제공'}</strong><small>{stamp(item.capturedAt)} KST</small><small>{item.width && item.height ? `${item.width} × ${item.height}` : '이미지 크기 미제공'}</small></div><span className={`ai-ocr-status ai-ocr-${statusOf(item).toLowerCase()}`}>{statusLabels[statusOf(item)]}</span></button>)}</div></section>
      <section className="flow-card" aria-label="촬영 이미지와 AI 분석 상태"><div className="flow-card-head"><div><h2>촬영 원본</h2><p>{image?.slotId || '촬영 이미지'} · {image ? stamp(image.capturedAt) : ''} KST</p></div></div>{image && <TemporaryAnalysisResults key={imageKey} source={source} image={image} refresh={imageKey} onAnalysis={receiveAnalysis} />}
      <div className="ai-detail-section"><h3>이미지 수신 정보</h3>{detail.error && <div role="alert"><p>이미지 상세 조회 실패: {detail.error}</p><button className="back-button" onClick={reload}>다시 조회</button></div>}{image && <><dl><dt>서버의 도서 수</dt><dd>{image.bookCount === null ? '미제공' : `${image.bookCount}권`}</dd><dt>수신 시각 · KST</dt><dd>{stamp(image.receivedAt)}</dd><dt>분석 완료 · KST</dt><dd>{stamp(image.completedAt)}</dd><dt>이미지 ID</dt><dd>{image.id}</dd></dl></>}</div></section></div>
      : <div className="flow-card ai-empty"><h3>아직 전송된 이미지가 없습니다</h3><p>사진이 도착하면 자동으로 표시합니다. 재촬영 비교와 통합 결과 영역도 위에서 확인할 수 있습니다.</p></div>}
      </RecaptureWorkspace>
    </>}
  </div>
}
