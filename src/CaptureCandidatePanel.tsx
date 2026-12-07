import { useState } from 'react'
import { CapturedImage } from './RecognitionShared'
import { useAnalysisPolling, useElapsedClock } from './useAnalysisPolling'
import { elapsedLabel } from './analysisPolling'
import { temporaryRecognitionApi, type AnalysisBook, type CaptureAnalysis, type CaptureImage } from './temporaryRecognitionApi'
import { identificationAppearance, identificationScoreLabel } from './recognitionAppearance'
import type { Detection } from './recognition'
import type { Source } from './recognitionApi'

export default function CaptureCandidatePanel({ source, image, label, roundLabel, onAddTarget, onAnalysis }: { source: Source; image: CaptureImage; label: string; roundLabel?: string; onAddTarget?: (image: CaptureImage, book: AnalysisBook) => void; onAnalysis?: (data: CaptureAnalysis) => void }) {
  const [selectedId, setSelectedId] = useState('')
  const key = JSON.stringify([source, image.sessionId, image.id])
  const analysis = useAnalysisPolling(key, signal => temporaryRecognitionApi.analysis(source, image, signal), data => onAnalysis?.(data))
  const status = analysis.data?.status ?? image.status
  const running = status === 'PENDING' || status === 'PROCESSING'
  const clock = useElapsedClock(running)
  const books = analysis.data?.status === 'DONE' ? analysis.data.result?.books ?? [] : []
  const selected = books.find(book => book.id === selectedId) ?? books[0]
  const detections: Detection[] = books.map(book => ({ id: book.id, bbox: book.bbox, status: 'unknown', ocr: { title: null, callNumber: null, rawText: null }, match: null, confidence: null, catalogTitle: book.title }))
  const stamp = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' }).format(new Date(image.capturedAt))
  return <section className="flow-card ai-comparison-panel" aria-label={label}>
    <div className="flow-card-head"><div><h2>{label}</h2><p>{stamp} KST · {image.slotId || '칸 미제공'}</p></div><span className={`ai-ocr-status ai-ocr-${status.toLowerCase()}`}>{({ PENDING: '분석 대기', PROCESSING: '분석 중', DONE: '분석 완료', FAILED: '분석 실패' })[status]}</span></div>
    <CapturedImage connection={source} result={{ sessionId: image.sessionId, image: { url: image.url, width: analysis.data?.result?.width || image.width, height: analysis.data?.result?.height || image.height }, detections }} visible={detections} selected={selected?.id} select={setSelectedId} appearances={Object.fromEntries(books.map(book => [book.id, identificationAppearance(book.score)]))} caption="책등 영역을 선택해 해당 촬영에서의 식별 후보와 점수를 확인하세요." />
    <div className="ai-detail-section">
      {running && <div className="ai-analysis-loading" role="status"><span className="ai-spinner" aria-hidden="true" /><div>AI 분석 {status === 'PENDING' ? '대기' : '진행'} 중<p>{image.receivedAt ? '수신 후' : '조회 후'} 경과 {elapsedLabel(image.receivedAt ? Date.parse(image.receivedAt) : clock.startedAt, clock.now)}</p></div></div>}
      {analysis.error && <p role="alert">분석 조회 실패: {analysis.error} 자동으로 다시 연결합니다.</p>}
      {status === 'FAILED' && <p role="alert">이 촬영의 분석에 실패했습니다. 정상 검수 완료가 아닙니다.</p>}
      <dl><dt>촬영별 검출 수</dt><dd>{analysis.data?.status === 'DONE' && analysis.data.result?.bookCount != null ? `${analysis.data.result.bookCount}권` : '미제공'}</dd><dt>촬영 차수</dt><dd>{roundLabel || '서버 정보 제공 대기'}</dd><dt>이미지 ID</dt><dd>{image.id}</dd></dl>
      {books.length > 0 && <label className="flow-field">비교할 도서 후보<select value={selected?.id ?? ''} onChange={event => setSelectedId(event.target.value)}>{books.map((book, index) => <option key={book.id} value={book.id}>{index + 1}. {book.title || '제목 후보 미제공'}</option>)}</select></label>}
      {selected && <div aria-live="polite"><h3>{selected.title || '제목 후보 미제공'}</h3><dl><dt>청구기호 후보</dt><dd>{selected.callNumber || '미제공'}</dd><dt>식별 점수</dt><dd>{identificationScoreLabel(selected.score)}</dd><dt>영역 ID</dt><dd>{selected.id}</dd><dt>재촬영 검토 영역</dt><dd>{selected.bbox ? `x ${selected.bbox.x}, y ${selected.bbox.y}, 폭 ${selected.bbox.width}, 높이 ${selected.bbox.height}` : '좌표 미제공'}</dd></dl>{onAddTarget && <button className="back-button" disabled={!selected.bbox} onClick={() => onAddTarget(image, selected)}>검토 영역으로 추가</button>}</div>}
      {status === 'DONE' && !analysis.data?.result?.books.length && <p>표시할 도서 후보가 없습니다. 검출 누락 영역 정보는 AI 제공 후 연결합니다.</p>}
      <small>점수는 score × 100이며 정확도나 오배가 판정이 아닙니다.</small>
    </div>
  </section>
}
