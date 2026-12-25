import { useEffect, useRef } from 'react'

/**
 * Re-runs `callback` when the tab regains focus/visibility and periodically
 * while visible, keeping multi-tab views in sync with minimal overhead.
 */
export function useAutoRefresh(callback: () => void, enabled = true, intervalMs = 15000) {
  const savedCallback = useRef(callback)
  savedCallback.current = callback

  useEffect(() => {
    if (!enabled) return

    const refresh = () => {
      if (document.visibilityState === 'visible') {
        savedCallback.current()
      }
    }

    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    const timer = intervalMs > 0 ? window.setInterval(refresh, intervalMs) : undefined

    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
      if (timer !== undefined) window.clearInterval(timer)
    }
  }, [enabled, intervalMs])
}
