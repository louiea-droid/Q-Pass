'use client'

import { useRef, useState } from 'react'
import { seatedCounts } from '@/lib/seating'
import type { SeatGuest, SeatTable } from '@/lib/types'
import FloorMap from './FloorMap'
import GuestSearch from './GuestSearch'
import TableDialog from './TableDialog'
import TableGuests from './TableGuests'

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
        {table && <TableGuests table={table} guests={guests.filter((g) => g.tableId === table.id)} />}
      </TableDialog>
    </div>
  )
}
