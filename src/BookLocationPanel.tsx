import { parseBookLocation, locationLabel } from './bookLocation'
import type { Book, Observation } from './demoModel'
import { provisionalShelfLevels, zoneLabel } from './shelfClassification'

function LocationCard({ title, place, diagramLevels, observed = false }: { title: string; place: string | null; diagramLevels: number; observed?: boolean }) {
  const parsed = parseBookLocation(place)
  return <article className={`book-location-card ${observed ? 'observed' : ''}`}>
    <h4>{title}</h4>
    <strong className="book-location-address">{locationLabel(place)}</strong>
    {parsed ? <>
      <div className="book-location-path" aria-label="위치 순서">
        <span><small>분류</small><b>{zoneLabel(parsed.zone!)}</b></span><i aria-hidden="true">→</i>
        <span><small>서가</small><b>{parsed.shelf}</b></span><i aria-hidden="true">→</i>
        <span><small>단</small><b>{parsed.level}단</b></span>
      </div>
      <div className="book-location-diagram" role="img" aria-label={`${parsed.shelf} 서가의 ${parsed.level}단 강조. 맨 아래가 1단이며 위로 갈수록 증가합니다. ${diagramLevels}단 임시 도식으로 실제 총 단수는 미확정입니다.`}>
        <span className="book-location-shelf-label">{parsed.shelf} 서가 · 단 위치 도식</span>
        <div className="book-location-tiers">
          {Array.from({ length: diagramLevels }, (_, i) => diagramLevels - i).map(level => <div key={level} className={`book-location-tier ${level === parsed.level ? 'target' : ''}`}>
            <span>{level}단</span><div>{level === parsed.level ? <strong>{observed ? '마지막 관측된 단' : '등록된 단'}</strong> : <span aria-hidden="true">—</span>}</div>
          </div>)}
        </div>
        <small>맨 아래가 1단이며 위로 갈수록 증가합니다.<br />임시 도식 · 실제 총 단수는 미확정입니다.<br />좌우 순서·실제 서가 크기를 나타내지 않습니다.</small>
      </div>
    </> : <p className="book-location-missing">{place ? '세부 위치를 해석할 수 없습니다. 제공된 위치를 그대로 표시합니다.' : '이번 점검에서는 관측되지 않았습니다. 등록 위치가 현재 위치를 의미하지는 않습니다.'}</p>}
  </article>
}

export default function BookLocationPanel({ book, observation }: { book: Book; observation: Observation }) {
  const observed = parseBookLocation(observation.place)
  const registered = parseBookLocation(book.registered)
  const comparable = observed && registered
  const matches = comparable && observed.shelf === registered.shelf && observed.level === registered.level
  // Provisional minimum; both diagrams use the same scale and include higher locations.
  const diagramLevels = Math.max(provisionalShelfLevels, observed?.level ?? 0, registered?.level ?? 0)
  return <section className="book-location-panel" aria-label={`${book.title} 위치 안내`}>
    <div className="book-location-intro"><span className="eyebrow">BOOK LOCATION</span><h3>어디에서 찾으면 되나요?</h3><p>{book.title} · {book.id} · 청구기호 {book.code}</p></div>
    <div className="book-location-notice">
      <strong>{!observation.place ? '현재 관측 위치를 알 수 없습니다' : observation.verdict === 'uncertain' ? '도서 식별이 불확실한 관측입니다' : '마지막 관측 위치를 먼저 확인하세요'}</strong>
      <p>{!observation.place ? '등록 위치는 참고 정보입니다. 현장 확인 또는 재점검이 필요합니다.' : `${locationLabel(observation.place)} · ${new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(observation.time)} KST`}</p>
      {observation.place && <small>현재의 확정 위치가 아닌 마지막 관측 기록입니다.{observation.verdict === 'uncertain' ? ' 이 도서가 맞는지 현장에서 확인하세요.' : ''}</small>}
    </div>
    {comparable && <p className={`book-location-difference ${matches ? 'matches' : ''}`}>{matches ? '등록 위치와 마지막 관측 위치가 같습니다.' : `위치 차이: 등록 ${registered.shelf} 서가 ${registered.level}단 → 관측 ${observed.shelf} 서가 ${observed.level}단`}</p>}
    <div className="book-location-cards"><LocationCard title="마지막 관측 위치" place={observation.place} diagramLevels={diagramLevels} observed /><LocationCard title="등록 위치 · 원래 있어야 할 곳" place={book.registered} diagramLevels={diagramLevels} /></div>
    <div className="book-location-precision"><h4>아직 제공되지 않은 위치 정보</h4><dl><div><dt>층</dt><dd>미제공</dd></div><div><dt>서가 앞면·뒷면</dt><dd>미제공</dd></div><div><dt>단 안의 좌우 순서</dt><dd>미제공</dd></div></dl><p>현재는 분류·서가·단까지 안내합니다. 한 권의 정확한 자리를 표시하려면 추가 위치 데이터가 필요합니다. 모든 위치는 시연용 샘플입니다.</p></div>
  </section>
}
