import type { Source } from './recognitionApi.ts'

export type ImageRequestInfo = {
  url: string; httpStatus: number | null; contentType: string | null; bytes: number | null;
  authSent: boolean; serverCode: string | null; requestId: string | null;
}
export type ImageDiagnostic = ImageRequestInfo & { code: string; message: string; phase: 'request' | 'response' | 'decode' }

export function safeImageUrl(value: string, secret?: string): string {
  try {
    const url = new URL(value, globalThis.location?.origin ?? 'http://localhost')
    if (!['http:', 'https:'].includes(url.protocol)) return '지원하지 않는 이미지 주소'
    let path = `${url.origin}${url.pathname}`
    if (secret) path = path.replaceAll(secret, '[hidden]').replaceAll(encodeURIComponent(secret), '[hidden]')
    return path
  } catch { return '유효하지 않은 이미지 주소' }
}

export function imageRequestInfo(url: string, source?: Source): ImageRequestInfo {
  const origin = globalThis.location?.origin ?? 'http://localhost'
  let authSent = false
  try { authSent = !!source?.apiKey && new URL(url, origin).origin === new URL(source.baseUrl, origin).origin } catch { /* Invalid URL is reported separately. */ }
  return { url: safeImageUrl(url, source?.apiKey), httpStatus: null, contentType: null, bytes: null, authSent, serverCode: null, requestId: null }
}

function safeHeader(value: string | null, secret?: string): string | null {
  if (!value || !/^[A-Za-z0-9_.:/-]{1,128}$/.test(value) || (secret && value.includes(secret))) return null
  return value
}

export function imageResponseInfo(info: ImageRequestInfo, response: Response, secret?: string): ImageRequestInfo {
  const mime = response.headers.get('content-type')?.split(';')[0].trim() ?? null
  return { ...info, httpStatus: response.status,
    contentType: mime && /^[A-Za-z0-9!#$&^_.+-]+\/[A-Za-z0-9!#$&^_.+-]+$/.test(mime) && !(secret && mime.includes(secret)) ? mime : null,
    serverCode: safeHeader(response.headers.get('ngrok-error-code'), secret),
    requestId: safeHeader(response.headers.get('x-request-id'), secret),
  }
}

export function imageDiagnostic(info: ImageRequestInfo, code: string, message: string, phase: ImageDiagnostic['phase']): ImageDiagnostic {
  return { ...info, code, message, phase }
}

export class RecognitionImageError extends Error {
  readonly diagnostic: ImageDiagnostic
  constructor(diagnostic: ImageDiagnostic) {
    super(diagnostic.message)
    this.name = 'RecognitionImageError'
    this.diagnostic = diagnostic
  }
}
