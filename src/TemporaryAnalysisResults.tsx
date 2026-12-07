import { useState } from 'react'
import { CapturedImage } from './RecognitionShared'
import { useQuery } from './useRecognitionQuery'
import { useAnalysisPolling, useElapsedClock } from './useAnalysisPolling'
import { elapsedLabel } from './analysisPolling'
import { temporaryRecognitionApi, type CaptureAnalysis, type CaptureImage } from './temporaryRecognitionApi'
import { buildInspectionReview } from './inspectionReview'
import type { Source } from './recognitionApi'
import type { Detection } from './recognition'
import { identificationAppearance, inspectionAppearance, scoreLegend, inspectionLegend } from './recognitionAppearance'
import { IdentificationBookResults, InspectionBookResults } from './RecognitionBookResults'

const analysisLabels = { PENDING: '분석 대기', PROCESSING: '분석 중', DONE: '분석 완료', FAILED: '분석 실패' }

export default function TemporaryAnalysisResults({ source, image, refresh, onAnalysis }: { source: Source; image: CaptureImage; refresh: string; onAnalysis: (data: CaptureAnalysis) => void }) {
  const [selection, setSelection] = useState({ scope: '', id: '' })
  const [inspectionSelection, setInspectionSelection] = useState({ scope: '', id: '' })
  const [viewMode, setViewMode] = useState<'identification' | 'inspection'>('identification')
  const [attempt, setAttempt] = useState(0)
  const key = JSON.stringify([source, image.id, image.sessionId, image.slotId, refresh, attempt])
  const analysis = useAnalysisPolling(key, signal => temporaryRecognitionApi.analysis(source, image, signal), onAnalysis)
  const order = useQuery(key, !!image.slotId && analysis.data?.status === 'DONE', signal => temporaryRecognitionApi.order(source, image.sessionId, image.slotId!, signal))
  const data = analysis.data
  const status = data?.status ?? image.status
  const running = status === 'PENDING' || status === 'PROCESSING'
  const clock = useElapsedClock(running)
  const elapsedStart = image.receivedAt ? Date.parse(image.receivedAt) : clock.startedAt
  const elapsedEnd = !running && data ? (image.completedAt ? Date.parse(image.completedAt) : analysis.receivedAt ?? clock.now) : clock.now
  const books = data?.status === 'DONE' ? data.result?.books ?? [] : []
  const selected = books.find(book => selection.scope === key && book.id === selection.id) ?? books[0]
  const select = (id: string) => setSelection({ scope: key, id })
  const detections: Detection[] = books.map(book => ({ id: book.id, bbox: book.bbox,
    status: 'unknown',
    ocr: { title: null, callNumber: null, rawText: null }, match: null, confidence: null, catalogTitle: book.title,
  }))
  const review = buildInspectionReview(books, order.data, image, data?.result)
  const selectedPlacement = review.entries.find(entry => inspectionSelection.scope === key && entry.key === inspectionSelection.id) ?? review.entries[0]
  const selectPlacement = (id: string) => setInspectionSelection({ scope: key, id })
  const isIdentification = viewMode === 'identification'
  // Different original sizes cannot share a coordinate space. Keep their results in the list.
  const inspectionDetections = review.entries.filter(entry => entry.source === 'analysis' || !books.length || review.sameDimensions).map(entry => entry.detection)
  const activeDetections = isIdentification ? detections : inspectionDetections
  const allDetections = isIdentification ? detections : review.entries.map(entry => entry.detection)
  const appearances = isIdentification
    ? Object.fromEntries(books.map(book => [book.id, identificationAppearance(book.score)]))
    : Object.fromEntries(review.entries.map(entry => [entry.key, inspectionAppearance(entry.serverStatus)]))
  const legend = isIdentification ? scoreLegend : inspectionLegend
  const dimensions = isIdentification || books.length ? data?.status === 'DONE' ? data.result : undefined : review.inspectionImage
  return <>
    <div className="ai-view-controls"><div className="ai-view-modes" role="group" aria-label="결과 보기 모드"><button className={`back-button ${isIdentification ? 'active' : ''}`} aria-pressed={isIdentification} onClick={() => setViewMode('identification')}>AI 식별 결과</button><button className={`back-button ${!isIdentification ? 'active' : ''}`} aria-pressed={!isIdentification} onClick={() => setViewMode('inspection')}>오배가 검수 결과</button></div><div className="ai-region-legend" aria-label={isIdentification ? '식별 점수 색상 기준' : '검수 판정 색상 기준'}>{legend.map(item => <span key={item.color}><i style={{ backgroundColor: item.color }} aria-hidden="true" />{item.label}</span>)}</div><p>{isIdentification ? '영역 색상은 원본 score 구간으로 구분합니다. 식별 점수는 score × 100이며 정확도나 확정 확률이 아닙니다.' : '영역 색상은 order-check의 status 기준입니다. 식별 점수로 오배가 여부를 판단하지 않습니다.'}</p></div>
    <CapturedImage connection={source} result={{ sessionId: image.sessionId, image: { url: image.url, width: dimensions?.width || image.width, height: dimensions?.height || image.height }, detections: allDetections }} visible={activeDetections} appearances={appearances} selected={isIdentification ? selected?.id : selectedPlacement?.key} select={isIdentification ? select : selectPlacement} caption={isIdentification ? books.length ? '도서 영역을 선택하면 바로 아래에 제목 후보, 청구기호 후보, 식별 점수를 표시합니다.' : 'HW가 전송한 촬영 원본입니다. 분석이 완료되면 도서 영역을 표시합니다.' : '판정이 없거나 검수 결과와 연결하지 못한 분석 영역은 회색 미확인으로 남깁니다. 미확인은 정상이 아닙니다.'} />
    <section className="ai-detail-section" aria-label="책등 분석 결과" aria-busy={running || analysis.state === 'loading'}><h3>책등 분석 결과</h3>
      {(running || analysis.state === 'loading') && <div className="ai-analysis-loading"><span className="ai-spinner" aria-hidden="true" /><div><strong role="status">{analysis.error ? '분석 결과에 다시 연결하는 중입니다' : running ? status === 'PENDING' ? '이미지 수신 완료 · 분석 대기 중' : 'AI가 책등을 분석하고 있습니다' : 'AI 분석 결과를 불러오는 중입니다'}</strong>{running && <><p>{image.receivedAt ? '수신 후 경과' : '조회 후 경과'} <time role="timer">{elapsedLabel(elapsedStart, elapsedEnd)}</time></p><small>3초 간격으로 자동 확인합니다. 완료되면 결과를 표시합니다.</small></>}</div></div>}
      {analysis.error && <div role="alert"><p>분석 결과 조회 실패: {analysis.error} 촬영 원본은 계속 확인할 수 있으며 3초 간격으로 다시 조회합니다.</p><button className="back-button" onClick={() => setAttempt(value => value + 1)}>지금 다시 조회</button></div>}
      {data && <>
        <span className={`ai-ocr-status ai-ocr-${data.status.toLowerCase()}`}>{analysisLabels[data.status]}</span>
        {data.status === 'FAILED' ? <div role="alert"><p>AI가 이 이미지의 분석 실패를 반환했습니다. 아래 분석 오류를 확인하세요. 정상 검수 완료가 아닙니다.</p><button className="back-button" onClick={() => setAttempt(value => value + 1)}>상태 다시 확인</button></div> : data.status === 'PENDING' || data.status === 'PROCESSING' ? null : <>
          <p>서버 보고 도서 수: {data.result?.bookCount == null ? '미제공' : `${data.result.bookCount}권`} · 표시할 책등: {books.length}건</p>
          {!books.length && <p>{data.result ? '표시할 책등별 결과가 없습니다.' : '서버는 완료 상태를 반환했지만 상세 분석 결과는 아직 제공하지 않았습니다.'}</p>}
          {books.length > 0 && <p className="ai-candidate-note">식별 후보는 소장 도서 확정 결과와 구분됩니다. 후보 순위 점수는 확정 확률이나 OCR 신뢰도가 아닙니다.</p>}
        </>}
        {data.error && <details className="ai-ocr-error"><summary>서버 분석 오류 보기</summary><pre>{data.error}</pre></details>}
      </>}
    </section>
    {isIdentification && <IdentificationBookResults books={books} selected={selected} select={select} />}
    {!isIdentification && data?.status === 'DONE' && <InspectionBookResults review={review} selected={selectedPlacement} select={selectPlacement} loading={order.state === 'loading'} error={order.error} hasSlot={!!image.slotId} />}
  </>
}
