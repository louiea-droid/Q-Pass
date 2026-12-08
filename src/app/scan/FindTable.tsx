'use client'

import { useEffect, useRef, useState } from 'react'
import { readSeating, saveSeating } from '@/lib/offline'
import type { SeatingData } from '@/lib/types'
import SeatingView from '../seating/SeatingView'
import SeatingBoundary from './SeatingBoundary'

/** Full-screen map and guest search for the door. Mounted only while open, so nothing loads until then. Native <dialog>, like the table pop-up. */
export default function FindTable({ event, onClose }: { event: string; onClose(): void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [data, setData] = useState<SeatingData | null>(null)
  const [saved, setSaved] = useState(false) // showing the copy kept on this phone
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])

  useEffect(() => {
    let live = true
    fetch(`/api/seating?event=${encodeURIComponent(event)}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? (r.json() as Promise<SeatingData>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        if (!live) return
        saveSeating(localStorage, event, d)
        setData(d)
        setSaved(false)
        setFailed(false)
      })
      .catch(() => {
        if (!live) return
        const copy = readSeating(localStorage, event)
        setData(copy)
        setSaved(!!copy)
        setFailed(!copy)
      })
    return () => {
      live = false
    }
  }, [event, attempt])

  return (
    <dialog
      ref={ref}
      aria-label="Find a table"
      // React 19 passes a nested pop-up's close event up to here; only this dialog's own close counts.
      onClose={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      // Full screen on a phone; a window like the table pop-up on a wider screen.
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-surface p-0 text-ink backdrop:bg-black/50 sm:m-auto sm:h-fit sm:max-h-[calc(100dvh-4rem)] sm:w-[min(44rem,calc(100vw-4rem))] sm:rounded-2xl sm:border sm:border-line sm:shadow-2xl"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-surface px-4 py-3">
        <h2 className="text-xl font-extrabold">Find a table</h2>
        <form method="dialog">
          <button className="h-10 rounded-xl border border-line-strong px-4 text-sm font-bold hover:bg-soft">Close</button>
        </form>
      </div>
      <div className="flex flex-col gap-3 p-4">
        {saved && <p className="rounded-xl bg-note p-3 text-sm text-note-ink">Saved copy, may be out of date</p>}
        {data ? (
          <SeatingBoundary>
            <SeatingView tables={data.tables} room={data.room} guests={data.guests} list />
          </SeatingBoundary>
        ) : failed ? (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="text-bad-text">{'Can\'t load the map. Check the connection and try again.'}</p>
            <button
              onClick={() => {
                setFailed(false)
                setAttempt((n) => n + 1)
              }}
              className="h-10 rounded-xl bg-primary px-4 text-sm font-bold text-primary-ink hover:bg-primary-hover"
            >
              Try again
            </button>
          </div>
        ) : (
          <p className="text-muted">Loading…</p>
        )}
      </div>
    </dialog>
  )
}
