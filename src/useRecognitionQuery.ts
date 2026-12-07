import { useEffect, useEffectEvent, useState } from 'react'

type Query<T> = { key: string; state: 'idle' | 'loading' | 'ready' | 'error'; data?: T; error?: string; receivedAt?: number }
export function useQuery<T>(key: string, enabled: boolean, load: (signal: AbortSignal) => Promise<T>): Query<T> {
  const [query, setQuery] = useState<Query<T>>({ key: '', state: 'loading' })
  const run = useEffectEvent(load)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let active = true
    const timeout = window.setTimeout(() => {
      active = false
      controller.abort()
      setQuery({ key, state: 'error', error: '서버가 15초 안에 응답하지 않았습니다. 서버 지연 또는 네트워크 상태를 확인한 뒤 다시 조회하세요.' })
    }, 15000)
    run(controller.signal).then(data => {
      if (active) setQuery({ key, state: 'ready', data, receivedAt: Date.now() })
    }).catch((error: unknown) => {
      if (active) setQuery({ key, state: 'error', error: error instanceof Error ? error.message : '조회 중 오류가 발생했습니다.' })
    }).finally(() => window.clearTimeout(timeout))
    return () => { active = false; controller.abort(); window.clearTimeout(timeout) }
  }, [key, enabled])
  // Hide the previous scope immediately, before effect cleanup or the next response.
  return !enabled ? { key, state: 'idle' } : query.key === key ? query : { key, state: 'loading' }
}
