type Status = 'PENDING' | 'PROCESSING' | 'DONE' | 'FAILED'

/** Poll sequentially; stop on a terminal response or when the screen is closed. */
export function startPolling<T>(
  load: (signal: AbortSignal) => Promise<T>,
  onData: (data: T) => void,
  onError: (error: Error) => void,
  isTerminal: (data: T) => boolean,
) {
  let active = true
  let timer: ReturnType<typeof setTimeout> | undefined
  let timeout: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined
  const run = async () => {
    const request = new AbortController()
    controller = request
    let terminal = false
    try {
      const expiry = new Promise<never>((_, reject) => {
        timeout = setTimeout(() => {
          reject(new Error('서버 조회 요청이 15초 안에 응답하지 않았습니다. 자동으로 다시 연결합니다.'))
          request.abort()
        }, 15000)
      })
      const data = await Promise.race([load(request.signal), expiry])
      if (!active || request.signal.aborted) return
      terminal = isTerminal(data)
      onData(data)
    } catch (error: unknown) {
      if (active) onError(error instanceof Error ? error : new Error('분석 결과를 조회하지 못했습니다.'))
    } finally {
      clearTimeout(timeout)
      if (active && !terminal) timer = setTimeout(() => { void run() }, 3000)
    }
  }
  void run()
  return () => {
    active = false
    clearTimeout(timer)
    clearTimeout(timeout)
    controller?.abort()
  }
}

export function startAnalysisPolling<T extends { status: Status }>(load: (signal: AbortSignal) => Promise<T>, onData: (data: T) => void, onError: (error: Error) => void) {
  return startPolling(load, onData, onError, data => data.status === 'DONE' || data.status === 'FAILED')
}

export function elapsedLabel(start: number, end: number): string {
  const seconds = Math.max(0, Math.floor((end - start) / 1000))
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}
