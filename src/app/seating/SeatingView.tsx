'use client'

import { useRef, useState } from 'react'
import { realTables, roomOf, seatedCounts } from '@/lib/seating'
import type { Room, SeatGuest, SeatTable } from '@/lib/types'
import FloorMap from './FloorMap'
import GuestSearch from './GuestSearch'
import TableDialog from './TableDialog'
import TableGuests from './TableGuests'

/**
 * A table that lights up for 3 seconds once its pop-up closes after a search pick.
 * `pick(id)` when a guest is chosen, `closed()` when the pop-up closes; put `mapRef` on a box around the FloorMap.
 */
export function useHighlight() {
  const [id, setId] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const picked = useRef<string | null>(null)
  const mapRef = useRef<HTMLDivElement>(null)
  const pick = (next: string) => {
    picked.current = next
  }
  const closed = () => {
    const next = picked.current
    if (!next) return
    picked.current = null
    clearTimeout(timer.current)
    setId(next)
    timer.current = setTimeout(() => setId(null), 3000)
    // The map may be wider than a phone: bring the table into view.
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    mapRef.current?.querySelector(`[data-table-id="${CSS.escape(next)}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: smooth ? 'smooth' : 'auto' })
  }
  return { highlight: id, pick, closed, mapRef }
}

/** The plan to look at, not change: search a guest, tap a table to see who sits there. */
export default function SeatingView({
  tables,
  room,
  guests,
  search = true,
  list = false,
  lit = null,
}: {
  tables: SeatTable[]
  /** The plan's size; an extended plan scrolls. */
  room?: Room
  guests: SeatGuest[]
  /** false: no search box (the Desk searches tables in its guest list). */
  search?: boolean
  /** true: every table as a big button under the map, for phones (the map's circles are small and can overlap). */
  list?: boolean
  /** A table to light up from outside, like a guest's Table tag on the Desk. */
  lit?: string | null
}) {
  const [open, setOpen] = useState<string | null>(null)
  const { highlight, pick, closed, mapRef } = useHighlight()
  if (!tables.length) return <p className="text-[0.9375rem] text-muted">No seating plan for this event yet.</p>

  const counts = seatedCounts(guests, tables)
  const table = tables.find((t) => t.id === open) ?? null

  return (
    <div className="flex flex-col gap-3">
      {search && (
        <GuestSearch
          guests={guests}
          tables={tables}
          onPick={(_, t) => {
            if (!t) return
            pick(t.id)
            setOpen(t.id)
          }}
        />
      )}
      <div ref={mapRef}>
        <FloorMap tables={tables} counts={counts} highlight={lit ?? highlight} onOpen={setOpen} room={roomOf(room)} />
      </div>
      {list && (
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-semibold">Or tap a table to see who sits there</p>
          <ul aria-label="Tables" className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2">
            {realTables(tables).map((t) => (
                <li key={t.id} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => setOpen(t.id)}
                    aria-label={`Table ${t.name}, ${counts.get(t.id) ?? 0} of ${t.seats} seats`}
                    className="flex min-h-12 w-full flex-col items-center justify-center rounded-lg border border-line-strong px-1 py-1 leading-tight transition-colors duration-200 hover:border-primary hover:bg-soft"
                  >
                    <span className="max-w-full truncate text-base font-extrabold">{t.name}</span>
                    <span className="text-xs text-muted tabular-nums">{counts.get(t.id) ?? 0}/{t.seats}</span>
                  </button>
                </li>
              ))}
          </ul>
        </div>
      )}
      <TableDialog
        table={table}
        onClose={() => {
          setOpen(null)
          closed()
        }}
      >
        {table && <TableGuests table={table} guests={guests.filter((g) => g.tableId === table.id)} />}
      </TableDialog>
    </div>
  )
}
