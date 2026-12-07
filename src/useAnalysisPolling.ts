import { useEffect, useEffectEvent, useState } from 'react'
import { startPolling } from './analysisPolling'
import type { CaptureAnalysis } from './temporaryRecognitionApi'

type LiveQuery<T> = { key: string; state: 'idle' | 'loading' | 'ready' | 'error'; data?: T; error?: string; receivedAt?: number }

export function useLiveQuery<T>(key: string, enabled: boolean, load: (signal: AbortSignal) => Promise<T>, onUpdate: (data: T) => void = () => {}, isTerminal: (data: T) => boolean = () => false): LiveQuery<T> {
  const [query, setQuery] = useState<LiveQuery<T>>({ key: '', state: 'loading' })
  const run = useEffectEvent(load)
  const notify = useEffectEvent(onUpdate)
  const terminal = useEffectEvent(isTerminal)
  useEffect(() => {
    if (!enabled) return
    return startPolling(
      signal => run(signal),
      data => {
        setQuery({ key, state: 'ready', data, receivedAt: Date.now() })
        notify(data)
      },
      error => setQuery(previous => ({ key, state: 'error', data: previous.key === key ? previous.data : undefined, error: error.message, receivedAt: previous.key === key ? previous.receivedAt : undefined })),
      data => terminal(data),
    )
  }, [key, enabled])
  return !enabled ? { key, state: 'idle' } : query.key === key ? query : { key, state: 'loading' }
}

export function useAnalysisPolling(key: string, load: (signal: AbortSignal) => Promise<CaptureAnalysis>, onUpdate: (data: CaptureAnalysis) => void) {
  return useLiveQuery(key, true, load, onUpdate, data => data.status === 'DONE' || data.status === 'FAILED')
}

export function useElapsedClock(running: boolean) {
  const [startedAt] = useState(Date.now)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [running])
  return { startedAt, now }
}
