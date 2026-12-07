import { useEffect, useState, type CSSProperties } from 'react'
import { boxPercent, statusLabels, type Detection, type RecognitionResult } from './recognition'
import { fetchRecognitionImageResource, type Source } from './recognitionApi'
import type { RegionAppearance } from './recognitionAppearance'
import { imageDiagnostic, imageRequestInfo, RecognitionImageError, type ImageDiagnostic } from './recognitionImageError'
type CapturedImageProps = { result: RecognitionResult; visible: Detection[]; selected?: string; select: (id: string) => void; connection: Source; caption?: string; appearances?: Record<string, RegionAppearance> }
export function CapturedImage(props: CapturedImageProps) {
  const [attempt, setAttempt] = useState(0)
  return <CapturedImageContent key={`${props.result.image?.url}-${attempt}`} {...props} retry={() => setAttempt(value => value + 1)} />
}
function CapturedImageContent({ result, visible, selected, select, retry, connection, caption, appearances }: CapturedImageProps & { retry: () => void }) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [mismatch, setMismatch] = useState(false)
  const [natural, setNatural] = useState({ width: 0, height: 0 })
  const [blobUrl, setBlobUrl] = useState<string>()
  const [imageError, setImageError] = useState<ImageDiagnostic | null>(null)
  const [requestInfo, setRequestInfo] = useState(() => imageRequestInfo(result.image?.url ?? '', connection))
  const imageUrl = result.image?.url
  useEffect(() => {
    if (!imageUrl) return
    const controller = new AbortController()
    let active = true
    let objectUrl: string | undefined
    const timeout = window.setTimeout(() => {
      active = false
      controller.abort()
      setImageError(imageDiagnostic(imageRequestInfo(imageUrl, connection), 'IMAGE_TIMEOUT', '이미지 파일을 15초 안에 수신하지 못했습니다. 서버 지연 또는 파일 전송 중단 여부를 확인하세요.', 'request'))
      setState('error')
    }, 15000)
    fetchRecognitionImageResource(imageUrl, controller.signal, connection).then(({ blob, info }) => {
      if (!active) return
      setRequestInfo(info)
      objectUrl = URL.createObjectURL(blob)
      setBlobUrl(objectUrl)
    }).catch((error: unknown) => {
      if (active) {
        setImageError(error instanceof RecognitionImageError ? error.diagnostic : imageDiagnostic(imageRequestInfo(imageUrl, connection), 'IMAGE_UNKNOWN_ERROR', '이미지 조회 중 확인할 수 없는 오류가 발생했습니다.', 'request'))
        setState('error')
      }
    }).finally(() => window.clearTimeout(timeout))
    return () => {
      active = false
      controller.abort()
      window.clearTimeout(timeout)
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [imageUrl, connection])
  useEffect(() => {
    if (!blobUrl || state !== 'loading') return
    const timeout = window.setTimeout(() => {
      setImageError(imageDiagnostic(requestInfo, 'IMAGE_DECODE_TIMEOUT', '파일을 받았지만 브라우저가 15초 안에 이미지를 표시하지 못했습니다. 파일 손상 또는 지원 형식을 확인하세요.', 'decode'))
      setState('error')
    }, 15000)
    return () => window.clearTimeout(timeout)
  }, [blobUrl, state, requestInfo])
  const image = result.image && { ...result.image, width: result.image.width || natural.width, height: result.image.height || natural.height }
  if (!image) return <p className="ai-empty">제공된 촬영 이미지가 없습니다. 목록에서 결과를 확인하세요.</p>
  return <figure className="ai-figure">
    {state === 'loading' && <p role="status">촬영 이미지를 불러오는 중입니다…</p>}
    {state === 'error' && <div className="ai-empty ai-image-error" role="alert"><strong>촬영 이미지를 불러오지 못했습니다</strong>{imageError && <><p>{imageError.message}</p><dl><dt>오류 코드</dt><dd><code>{imageError.code}</code></dd><dt>발생 단계</dt><dd>{imageError.phase === 'request' ? '이미지 서버 연결·요청' : imageError.phase === 'response' ? '이미지 파일 응답·수신' : '브라우저 이미지 표시'}</dd><dt>HTTP 상태</dt><dd>{imageError.httpStatus === null ? '확인 불가 · 브라우저가 응답 상태를 제공하지 않음' : imageError.httpStatus}</dd><dt>이미지 주소</dt><dd><code>{imageError.url}</code></dd><dt>응답 형식</dt><dd>{imageError.contentType || '확인 불가'}</dd><dt>수신 크기</dt><dd>{imageError.bytes === null ? '확인 불가' : `${imageError.bytes.toLocaleString('ko-KR')} bytes`}</dd><dt>API 키 전송</dt><dd>{imageError.authSent ? '해당 서버에 전송함 · 값은 숨김' : '전송하지 않음 · 미입력 또는 다른 출처의 이미지 서버'}</dd>{imageError.serverCode && <><dt>서버 오류 코드</dt><dd><code>{imageError.serverCode}</code></dd></>}{imageError.requestId && <><dt>서버 요청 ID</dt><dd><code>{imageError.requestId}</code></dd></>}</dl></>}<p>분석 완료 상태와 원본 이미지 파일 제공 여부는 별개입니다. 목록과 분석 결과는 계속 확인할 수 있습니다.</p><p><button className="back-button" onClick={retry}>이미지 다시 불러오기</button></p></div>}
    <div className="ai-image" style={{ display: state === 'error' ? 'none' : undefined, aspectRatio: image.width && image.height ? `${image.width} / ${image.height}` : undefined }}>
      {blobUrl && <img key={blobUrl} src={blobUrl} alt="선택한 스캔 세션의 서가 촬영 이미지" onError={() => { setImageError(imageDiagnostic(requestInfo, 'IMAGE_DECODE_ERROR', '이미지 파일 수신은 완료했지만 브라우저가 파일을 해석하지 못했습니다. 이미지 손상 또는 지원하지 않는 형식일 수 있습니다.', 'decode')); setState('error') }} onLoad={e => { const { naturalWidth: width, naturalHeight: height } = e.currentTarget; setNatural({ width, height }); setState('ready'); setMismatch((!!result.image?.width && width !== result.image.width) || (!!result.image?.height && height !== result.image.height)) }} />}
      {state === 'ready' && !mismatch && visible.map(detection => {
        const coordinates = boxPercent(detection.bbox, image)
        const appearance = appearances?.[detection.id]
        const style: CSSProperties | null = coordinates && { ...coordinates, ...(appearance ? { '--ai-color': appearance.color, '--ai-label-color': appearance.textColor } : {}) }
        const ordinal = result.detections.indexOf(detection) + 1
        const label = `책등 ${ordinal} · ${appearance?.label ?? statusLabels[detection.status]} · ${detection.catalogTitle || detection.ocr.title || '제목 후보 미제공'}`
        return style && <button key={detection.id} style={style} className={`ai-box ai-${detection.status} ${selected === detection.id ? 'selected' : ''}`} aria-label={label} title={label} aria-pressed={selected === detection.id} onClick={() => select(detection.id)}><span>{ordinal}</span></button>
      })}
    </div>
    <figcaption>{caption || `${image.width} × ${image.height} 원본 좌표 기준 · 박스 또는 결과 목록을 선택하세요.`}</figcaption>
    {mismatch && <p role="alert">실제 이미지 크기와 API의 원본 크기가 달라 검출 영역을 표시하지 않습니다.</p>}
  </figure>
}
