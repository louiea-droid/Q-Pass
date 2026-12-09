'use client'

import { useCallback, useEffect, useState } from 'react'
import type { RaffleState } from '@/lib/types'

/**
 * The event's raffle, checked every `ms` while the page is visible (a draw can come from another phone or laptop).
 * error: 'signedOut' when the session ran out, otherwise a message; the last good state stays shown.
 */
export function useRaffle(event: string, ms: number, initial?: RaffleState) {
  const [state, setState] = useState(initial)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/raffle?event=${encodeURIComponent(event)}`, { cache: 'no-store' })
      if (res.status === 401) return setError('signedOut')
      const body = await res.json()
      if (!res.ok) throw new Error(body.error ?? 'Couldn’t load the raffle')
      setState(body)
      setError('')
    } catch (e) {
      setError((e as Error).message === 'Failed to fetch' ? 'No connection. Trying again…' : (e as Error).message)
    }
  }, [event])

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>
    const tick = async () => {
      if (document.visibilityState === 'visible') await refresh()
      if (!cancelled) timer = setTimeout(tick, ms)
    }
    tick()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [refresh, ms])

  return { state, error, refresh }
}
