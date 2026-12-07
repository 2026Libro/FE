import { useState, type ReactNode } from 'react'
import CaptureCandidatePanel from './CaptureCandidatePanel'
import { addReviewTarget, captureBookCount, comparisonImages, integratedBookCount, reviewTargetKey, roundForImage, type CaptureRoundView, type IntegratedCaptureView, type ReviewTarget } from './recaptureReview'
import { identificationScoreLabel } from './recognitionAppearance'
import type { AnalysisBook, CaptureAnalysis, CaptureImage } from './temporaryRecognitionApi'
import type { Source } from './recognitionApi'

type View = 'captures' | 'targets' | 'comparison' | 'integrated'
const views: { id: View; label: string }[] = [
  { id: 'captures', label: '차수별 촬영 결과' }, { id: 'targets', label: '재촬영 대상 영역' },
  { id: 'comparison', label: '재촬영 전후 비교' }, { id: 'integrated', label: '최종 통합 결과' },
]
const stamp = (image: CaptureImage) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' }).format(new Date(image.capturedAt))
const roundName = (rounds: CaptureRoundView[], imageId: string) => {
  const round = roundForImage(rounds, imageId)
  return round ? `${round.number}차 촬영` : '차수 정보 미제공'
}

export default function RecaptureWorkspace({ source, scope, images, selectedImage, onSelectImage, onAnalysis, rounds = [], integrated, children }: {
  source: Source; scope: string; images: CaptureImage[]; selectedImage?: CaptureImage; onSelectImage: (id: string) => void;
  onAnalysis: (data: CaptureAnalysis) => void; rounds?: CaptureRoundView[]; integrated?: IntegratedCaptureView; children: ReactNode;
}) {
  const [view, setView] = useState<View>('captures')
  const [comparison, setComparison] = useState({ before: '', after: '' })
  const [targets, setTargets] = useState<ReviewTarget[]>([])
  const pair = comparisonImages(images, comparison.before, comparison.after)
  const selectedRound = selectedImage ? roundForImage(rounds, selectedImage.id) : undefined
  const finalResult = integrated?.status === 'completed' ? integrated : undefined
  const finalCount = integratedBookCount(integrated)
  const imageCount = selectedImage ? captureBookCount(selectedImage) : null
  const addTarget = (image: CaptureImage, book: AnalysisBook) => setTargets(previous => addReviewTarget(previous, { image, book }))
  const panelId = 'ai-recapture-workspace-panel'
  return <section className="ai-recapture-workspace" aria-label="촬영 및 재촬영 결과">
    <div className="flow-card ai-recapture-header"><div className="flow-card-head"><div><span className="ai-workspace-eyebrow">CAPTURE REVIEW</span><h2>촬영 이력과 재촬영 검토</h2><p>촬영별 분석, 재촬영 검토 영역, 전후 비교와 최종 결과를 구분해 확인하세요.</p></div><span className="ai-ocr-status">{rounds.length ? `${rounds.length}개 촬영 차수` : '촬영 차수 정보 대기'}</span></div>
      <div className="ai-recapture-metrics"><div><small>선택 이미지 검출 수</small><strong>{imageCount === null ? '미제공' : `${imageCount}권`}</strong></div><div><small>선택 촬영 차수</small><strong>{selectedRound ? `${selectedRound.number}차` : '미제공'}</strong></div><div><small>해당 차수의 도서 수</small><strong>{selectedRound?.bookCount == null ? '미제공' : `${selectedRound.bookCount}권`}</strong></div><div><small>최종 통합 도서 수</small><strong>{finalCount === null ? '통합 결과 대기' : `${finalCount}권`}</strong></div></div>
      {!rounds.length && <p className="ai-source-note">현재 사진별 결과를 조회할 수 있습니다. 1차·2차·N차 구분과 재촬영 연결 정보는 AI가 제공하면 표시됩니다. 사진 목록의 번호는 촬영 차수가 아닙니다.</p>}
      <div className="ai-workspace-tabs" role="tablist" aria-label="재촬영 작업 보기">{views.map((item, index) => <button id={`ai-recapture-tab-${item.id}`} key={item.id} role="tab" tabIndex={view === item.id ? 0 : -1} aria-selected={view === item.id} aria-controls={panelId} className={view === item.id ? 'active' : ''} onClick={() => setView(item.id)} onKeyDown={event => { const next = event.key === 'ArrowRight' ? (index + 1) % views.length : event.key === 'ArrowLeft' ? (index + views.length - 1) % views.length : event.key === 'Home' ? 0 : event.key === 'End' ? views.length - 1 : null; if (next === null) return; event.preventDefault(); setView(views[next].id); document.getElementById(`ai-recapture-tab-${views[next].id}`)?.focus() }}>{item.label}{item.id === 'targets' && targets.length > 0 && <span>{targets.length}</span>}</button>)}</div>
    </div>
    <div id={panelId} role="tabpanel" aria-labelledby={`ai-recapture-tab-${view}`} className="ai-workspace-panel">
      {view === 'captures' && <>
        <div className="flow-card ai-round-selector"><label className="flow-field">촬영 차수<select disabled={!rounds.length} value={selectedRound?.id ?? ''} onChange={event => { const round = rounds.find(item => item.id === event.target.value); const first = images.find(image => round?.imageIds.includes(image.id)); if (first) onSelectImage(first.id) }}><option value="" disabled>차수 정보 제공 대기 · 현재 사진별 조회</option>{[...rounds].sort((a, b) => a.number - b.number).map(round => <option key={round.id} value={round.id}>{round.number}차 촬영 · 검출 {round.bookCount ?? '미제공'}{round.bookCount === null ? '' : '권'}</option>)}</select></label></div>
        {children}
      </>}
      {view === 'targets' && <>
        <div className="flow-card"><div className="flow-card-head"><div><h2>재촬영 검토 영역</h2><p>도서 영역과 식별 점수를 확인하고 검토할 영역을 선택하세요.</p></div><button className="back-button" disabled title="AI 재촬영 요청 규격이 확정되면 연결됩니다">재촬영 요청 연결 대기</button></div><div className="ai-controls"><label className="flow-field">검토할 촬영 이미지<select disabled={!images.length} value={selectedImage?.id ?? ''} onChange={event => onSelectImage(event.target.value)}>{images.map(image => <option key={image.id} value={image.id}>{stamp(image)} KST · {image.slotId || '칸 미제공'} · {image.id}</option>)}</select></label></div><p className="ai-source-note">AI가 지정하는 재촬영 대상·검출 누락 영역은 아직 제공되지 않았습니다. 아래 검토 목록은 관리자가 선택한 영역이며 현재 화면에만 유지되고 HW로 전송되지 않습니다.</p></div>
        {selectedImage ? <CaptureCandidatePanel key={`${scope}-${selectedImage.id}`} source={source} image={selectedImage} label="재촬영 검토할 도서 선택" roundLabel={roundName(rounds, selectedImage.id)} onAddTarget={addTarget} onAnalysis={onAnalysis} /> : <div className="flow-card ai-empty"><h3>검토할 촬영 이미지가 없습니다</h3><p>촬영 이미지가 수신되면 도서 영역을 선택할 수 있습니다.</p></div>}
        <section className="flow-card"><div className="flow-card-head"><div><h2>관리자 선택 영역 · {targets.length}개</h2><p>각 영역의 촬영 이미지와 선택 시점의 식별 결과입니다.</p></div></div>{targets.length ? <div className="ai-review-table-wrap"><table className="ai-review-table"><thead><tr><th>도서 후보 / 영역</th><th>촬영 정보</th><th>식별 점수</th><th>검토 상태</th></tr></thead><tbody>{targets.map(target => <tr key={reviewTargetKey(target)}><td><strong>{target.book.title || '제목 후보 미제공'}</strong><small>{target.book.callNumber || '청구기호 후보 미제공'}</small><small>{target.book.id} · {target.book.bbox && `x ${target.book.bbox.x}, y ${target.book.bbox.y}, 폭 ${target.book.bbox.width}, 높이 ${target.book.bbox.height}`}</small></td><td>{roundName(rounds, target.image.id)}<small>{stamp(target.image)} KST</small><button className="ai-review-text-button" onClick={() => onSelectImage(target.image.id)}>원본 선택</button></td><td>{identificationScoreLabel(target.book.score)}</td><td><span className="ai-ocr-status">관리자 선택 · 미전송</span><button className="ai-review-text-button" onClick={() => setTargets(previous => previous.filter(item => reviewTargetKey(item) !== reviewTargetKey(target)))}>검토 목록에서 제외</button></td></tr>)}</tbody></table></div> : <div className="ai-empty"><h3>선택한 검토 영역이 없습니다</h3><p>도서 영역을 선택한 뒤 ‘검토 영역으로 추가’를 누르세요. 식별 점수만으로 재촬영을 자동 요청하지 않습니다.</p></div>}</section>
      </>}
      {view === 'comparison' && <>
        <section className="flow-card"><div className="flow-card-head"><div><h2>재촬영 전후 식별 결과 비교</h2><p>두 촬영 이미지에서 도서 후보를 직접 선택해 나란히 확인하세요.</p></div></div><p className="ai-source-note">현재는 이미지 비교를 제공합니다. 같은 영역 ID·제목만으로 동일 도서를 연결하지 않으며, 촬영 차수와 재촬영 전후 관계는 서버 정보 제공 후 확인됩니다.</p><div className="ai-controls"><label className="flow-field">비교 기준 이미지<select disabled={!pair.before} value={pair.before?.id ?? ''} onChange={event => setComparison(previous => ({ ...previous, before: event.target.value }))}>{images.filter(image => image.id !== pair.after?.id).map(image => <option key={image.id} value={image.id}>{stamp(image)} KST · {image.id}</option>)}</select></label><label className="flow-field">비교 대상 이미지<select disabled={!pair.before} value={pair.after?.id ?? ''} onChange={event => setComparison(previous => ({ ...previous, after: event.target.value }))}>{images.map(image => <option key={image.id} value={image.id}>{stamp(image)} KST · {image.id}</option>)}</select></label></div></section>
        {pair.before && pair.after ? <div className="ai-comparison-grid"><CaptureCandidatePanel key={`${scope}-before-${pair.before.id}`} source={source} image={pair.before} label="비교 기준 촬영" roundLabel={roundName(rounds, pair.before.id)} onAnalysis={onAnalysis} /><CaptureCandidatePanel key={`${scope}-after-${pair.after.id}`} source={source} image={pair.after} label="비교 대상 촬영" roundLabel={roundName(rounds, pair.after.id)} onAnalysis={onAnalysis} /></div> : <div className="flow-card ai-empty"><h3>비교할 이미지가 두 장 이상 필요합니다</h3><p>다른 촬영 이미지가 수신되면 비교할 수 있습니다.</p></div>}
      </>}
      {view === 'integrated' && <section className="flow-card"><div className="flow-card-head"><div><h2>최종 통합 결과</h2><p>여러 차수의 중복 관측을 통합한 서버의 최종 결과를 확인하는 영역입니다.</p></div><span className={`ai-ocr-status ${integrated?.status === 'failed' ? 'ai-ocr-failed' : ''}`}>{integrated?.status === 'failed' ? '통합 실패' : integrated?.status === 'processing' ? '통합 중' : finalResult ? '통합 분석 완료' : '통합 결과 대기'}</span></div><div className="ai-recapture-metrics"><div><small>최종 도서 수</small><strong>{finalResult?.bookCount == null ? '미제공' : `${finalResult.bookCount}권`}</strong></div><div><small>통합에 반영된 촬영 차수</small><strong>{finalResult ? `${finalResult.roundIds.length}개` : '미제공'}</strong></div></div><p className="ai-source-note">차수별 검출 수를 더하거나 같은 제목의 후보를 합쳐 최종 도서 수를 만들지 않습니다. 최종 식별 결과와 오배가 검수 결과도 별개입니다.</p><div className="ai-review-table-wrap"><table className="ai-review-table"><thead><tr><th>통합 도서 후보</th><th>청구기호 후보</th><th>식별 점수</th><th>반영 촬영 차수</th></tr></thead><tbody>{finalResult?.books.length ? finalResult.books.map(book => <tr key={book.id}><td>{book.title || '미제공'}</td><td>{book.callNumber || '미제공'}</td><td>{identificationScoreLabel(book.score)}</td><td>{book.roundIds.map(id => { const round = rounds.find(item => item.id === id); return round ? `${round.number}차` : '차수 미제공' }).join(', ') || '미제공'}</td></tr>) : <tr><td colSpan={4}><div className="ai-empty"><h3>{integrated?.status === 'failed' ? '서버에서 통합 실패를 반환했습니다' : '최종 통합 목록을 아직 받지 못했습니다'}</h3><p>촬영별 분석 결과는 ‘차수별 촬영 결과’에서 계속 확인할 수 있습니다.</p></div></td></tr>}</tbody></table></div></section>}
    </div>
  </section>
}
