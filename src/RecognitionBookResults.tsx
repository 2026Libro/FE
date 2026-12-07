import type { AnalysisBook } from './temporaryRecognitionApi'
import { inspectionCategory, type InspectionEntry, type buildInspectionReview } from './inspectionReview'
import { identificationAppearance, identificationScoreLabel, inspectionAppearance } from './recognitionAppearance'

const candidateLabel = (status: string) => ({ SUGGESTED: '식별 후보', IDENTIFIED: '서버 식별 완료', NOT_FOUND: '후보 없음', FAILED: '식별 실패', UNCERTAIN: '불확실', CANDIDATE_ONLY: '후보만 있음' })[status] || status

export function IdentificationBookResults({ books, selected, select }: { books: AnalysisBook[]; selected?: AnalysisBook; select: (id: string) => void }) {
  if (!books.length) return null
  return <>
    {selected && <section className="ai-detail-section" aria-label="선택한 도서 식별 정보" aria-live="polite"><h3>{selected.title || '제목 후보 미제공'}</h3><dl>
      <dt>제목 후보</dt><dd>{selected.title || '미제공'}</dd>
      <dt>청구기호 후보</dt><dd>{selected.callNumber || '미제공'}</dd>
      <dt>식별 점수</dt><dd><span className="ai-region-dot" style={{ backgroundColor: identificationAppearance(selected.score).color }} /> {identificationScoreLabel(selected.score)}</dd>
      <dt>식별 상태</dt><dd>{candidateLabel(selected.status)}</dd>
      <dt>소장 확인</dt><dd>{selected.holdingConfirmed ? '서버에서 확인됨' : '미확정'}</dd>
      <dt>도서/복본 ID</dt><dd>{selected.bookCopyId || '미제공'}</dd>
      <dt>원본 좌표</dt><dd>{selected.bbox ? `x ${selected.bbox.x}, y ${selected.bbox.y}, 폭 ${selected.bbox.width}, 높이 ${selected.bbox.height} px` : '미제공 또는 지원하지 않는 좌표 형식'}</dd>
    </dl><small>식별 점수는 score × 100으로 표시한 후보 순위 점수이며 정확도나 확정 확률이 아닙니다.</small></section>}
    <div className="ai-results" aria-label="도서 식별 후보 목록">{books.map((book, index) => <button key={book.id} className={`ai-result ${selected?.id === book.id ? 'selected' : ''}`} aria-pressed={selected?.id === book.id} onClick={() => select(book.id)}>
      <span className="ai-result-number">{index + 1}</span><span className="ai-region-dot" style={{ backgroundColor: identificationAppearance(book.score).color }} aria-hidden="true" />
      <div><strong>{book.title || '제목 후보 미제공'}</strong><small>{book.id} · {candidateLabel(book.status)}{!book.bbox && ' · 검출 좌표 미제공'}</small><small>청구기호 후보: {book.callNumber || '미제공'}</small><small>식별 점수: {identificationScoreLabel(book.score)}</small></div>
    </button>)}</div>
  </>
}

function inspectionNote(entry: InspectionEntry) {
  if (entry.source === 'analysis') return '검수 결과와 연결을 확인하지 못한 분석 영역입니다. 정상·경고 여부와 제외 사유는 확인되지 않았습니다.'
  if (inspectionCategory(entry.serverStatus) !== 'unconfirmed') return null
  if (entry.serverStatus === 'UNIDENTIFIED') return '서버가 미식별 상태를 반환했습니다. 상세 제외 사유는 제공되지 않았습니다.'
  return entry.serverStatus ? '서버 상태에 대한 판정 기준이 확인되지 않았습니다. 원본 상태를 확인하세요.' : '서버가 검수 판정을 제공하지 않았습니다. 제외 사유는 제공되지 않았습니다.'
}

export function InspectionBookResults({ review, selected, select, loading, error, hasSlot }: { review: ReturnType<typeof buildInspectionReview>; selected?: InspectionEntry; select: (id: string) => void; loading: boolean; error?: string; hasSlot: boolean }) {
  const { entries, summary, unlinkedCount } = review
  const inspections = entries.filter(entry => entry.source === 'inspection')
  const analyses = entries.filter(entry => entry.source === 'analysis')
  const ordinals = new Map(entries.map((entry, index) => [entry.key, index + 1]))
  const renderEntries = (items: InspectionEntry[]) => <div className="ai-results">{items.map(entry => <button
    key={entry.key} className={`ai-result ${selected?.key === entry.key ? 'selected' : ''}`}
    aria-pressed={selected?.key === entry.key} onClick={() => select(entry.key)}
  >
    <span className="ai-result-number">{ordinals.get(entry.key)}</span>
    <span className="ai-region-dot" style={{ backgroundColor: inspectionAppearance(entry.serverStatus).color }} aria-hidden="true" />
    <div>
      <strong>{entry.detection.catalogTitle || '제목 미제공'}</strong>
      <small>{entry.source === 'analysis' ? '청구기호 후보: ' : '청구기호: '}{entry.detection.catalogCallNumber || '미제공'}</small>
      <small>{entry.sourceId} · {inspectionAppearance(entry.serverStatus).label}{!entry.detection.bbox && ' · 검출 좌표 미제공'}</small>
    </div>
  </button>)}</div>
  return <section className="ai-detail-section" aria-label="오배가 검수 결과"><h3>오배가 검수 결과</h3><p>서버 order-check의 status를 표시합니다. AI 식별 점수와 별개이며, 판정이 없거나 오배가 0건이라는 이유만으로 정상 검수 완료로 처리하지 않습니다.</p>
    {!hasSlot ? <p>칸 정보가 없어 검수 결과를 조회할 수 없습니다.</p> : loading ? <p role="status">검수 결과를 불러오는 중입니다…</p> : error ? <p role="alert">검수 결과 조회 실패: {error}</p> : <p>서버 검수: 정상 {summary.normal}건 · 경고 {summary.warning}건 · 미확인 {summary.unconfirmed}건</p>}
    {!loading && !error && hasSlot && !inspections.length && <p>이 촬영 이미지에 연결된 도서별 검수 결과가 없습니다. 판정 제공 대기 상태입니다.</p>}
    {(summary.unconfirmed > 0 || unlinkedCount > 0) && <p className="ai-candidate-note">미확인이 남아 있습니다. 경고가 없더라도 전체 정상으로 판단할 수 없습니다.</p>}
    {selected && <div aria-label="선택한 도서 검수 정보" aria-live="polite"><h3>{selected.detection.catalogTitle || '제목 미제공'}</h3><dl><dt>{selected.source === 'analysis' ? '청구기호 후보' : '청구기호'}</dt><dd>{selected.detection.catalogCallNumber || '미제공'}</dd><dt>검수 판정</dt><dd><span className="ai-region-dot" style={{ backgroundColor: inspectionAppearance(selected.serverStatus).color }} /> {inspectionAppearance(selected.serverStatus).label}</dd><dt>서버 status</dt><dd>{selected.serverStatus || '미제공'}</dd><dt>{selected.source === 'analysis' ? '분석 영역 ID' : '관측 ID'}</dt><dd>{selected.sourceId}</dd></dl>{inspectionNote(selected) && <p>{inspectionNote(selected)}</p>}</div>}
    {inspections.length > 0 && <><h4>서버 검수 결과</h4>{renderEntries(inspections)}</>}
    {analyses.length > 0 && <><h4>판정 연결 미확인 분석 영역 · {unlinkedCount}건</h4><p>검수 응답에서 연결을 확인하지 못한 영역도 숨기지 않습니다. 서버 검수 결과와 중복될 수 있어 위 집계와 합산하지 않습니다. 제외 사유는 서버 제공 전까지 확인할 수 없습니다.</p>{renderEntries(analyses)}</>}
    {inspections.length > 0 && analyses.length > 0 && !review.sameDimensions && <p>분석과 검수의 원본 크기가 일치하는지 확인할 수 없어 검수 좌표를 원본에 겹쳐 표시하지 않습니다. 검수 결과는 목록에서 확인할 수 있습니다.</p>}
  </section>
}
