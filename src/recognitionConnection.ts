import type { Source } from './recognitionApi.ts'

export function recognitionSource(baseUrl: string | undefined): Source {
  return { mode: 'http', baseUrl: baseUrl?.trim().replace(/\/+$/, '') ?? '', scenario: 'normal' }
}

export function connectionProblem(baseUrl: string, origin: string): string | undefined {
  if (!baseUrl) return '백엔드 서버 주소가 설정되지 않았습니다. 서비스 관리자에게 연결 설정 확인을 요청하세요.'
  try {
    if (!/^https?:\/\//i.test(baseUrl) && !/^\/(?!\/)/.test(baseUrl)) throw new Error()
    const url = new URL(baseUrl, origin)
    if (url.username || url.password || url.search || url.hash) throw new Error()
    if (origin.startsWith('https:') && url.protocol === 'http:') return '보안 연결(HTTPS) 화면에서 HTTP 백엔드 연결이 차단됩니다. 서버의 HTTPS 설정을 확인하세요.'
  } catch {
    return '백엔드 서버 주소 설정이 올바르지 않습니다. 서비스 관리자에게 연결 설정 확인을 요청하세요.'
  }
}

export function httpProblem(status: number, tunnelCode?: string | null): string {
  if (tunnelCode === 'ERR_NGROK_3200' || tunnelCode === '3200') return '백엔드 연결 주소의 ngrok 터널이 오프라인입니다 (ERR_NGROK_3200). 서버 담당자에게 터널 재실행 또는 연결 주소 갱신을 요청하세요.'
  const reason = status === 401 ? '인증 정보가 없거나 올바르지 않습니다. API 키가 필요한 서버라면 입력한 키를 확인하세요.'
    : status === 403 ? '이 자료를 조회할 권한이 없습니다.'
    : status === 404 ? '요청한 자료 또는 API 경로를 찾을 수 없습니다. 서버 주소와 API 경로를 확인하세요.'
    : status === 429 ? '요청이 많아 서버가 조회를 제한했습니다. 잠시 후 다시 시도하세요.'
    : status >= 500 ? '백엔드 서버에서 오류가 발생했습니다. 서버 상태를 확인하세요.'
    : '서버가 요청을 처리하지 못했습니다. 서비스 관리자에게 문의하세요.'
  return `API 조회 실패 (HTTP ${status}). ${reason}`
}
