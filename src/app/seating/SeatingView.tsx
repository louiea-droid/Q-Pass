'use client'

import { useRef, useState } from 'react'
import { seatedCounts } from '@/lib/seating'
import type { SeatGuest, SeatTable } from '@/lib/types'
import FloorMap from './FloorMap'
import GuestSearch from './GuestSearch'
import TableDialog from './TableDialog'

/** A table id that lights up for 3 seconds after `flash(id)`. */
export function useHighlight(): [string | null, (id: string) => void] {
  const [id, setId] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const flash = (next: string) => {
    clearTimeout(timer.current)
    setId(next)
    timer.current = setTimeout(() => setId(null), 3000)
  }
  return [id, flash]
}

/** The plan to look at, not change: search a guest, tap a table to see who sits there. */
export default function SeatingView({ tables, guests }: { tables: SeatTable[]; guests: SeatGuest[] }) {
  const [open, setOpen] = useState<string | null>(null)
  const [highlight, flash] = useHighlight()
  if (!tables.length) return <p className="text-[15px] text-muted">No seating plan for this event yet.</p>

  const counts = seatedCounts(guests, tables)
  const table = tables.find((t) => t.id === open) ?? null
  const here = guests.filter((g) => g.tableId === open)
  const n = counts.get(open ?? '') ?? 0

  return (
    <div className="flex flex-col gap-3">
      <GuestSearch
        guests={guests}
        tables={tables}
        onPick={(_, t) => {
          if (!t) return
          flash(t.id)
          setOpen(t.id)
        }}
      />
      <FloorMap tables={tables} counts={counts} highlight={highlight} onOpen={setOpen} />
      <TableDialog table={table} onClose={() => setOpen(null)}>
        {table?.shape === 'stage' ? (
          <p className="text-[15px] text-muted">The front of the room.</p>
        ) : (
          table && (
            <>
              <p className={`text-sm font-semibold ${n > table.seats ? 'text-bad-text' : 'text-muted'}`}>
                {n}/{table.seats} seated
              </p>
              {here.length ? (
                <ul className="flex flex-col divide-y divide-line">
                  {here.map((g) => (
                    <li key={g.ticket} className="py-2 text-lg font-semibold">
                      {g.name} <span className="text-sm font-medium text-muted">{g.ticket}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[15px] text-muted">Nobody is seated here yet.</p>
              )}
            </>
          )
        )}
      </TableDialog>
    </div>
  )
}
