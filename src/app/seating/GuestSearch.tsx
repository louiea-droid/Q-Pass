'use client'

import { useState } from 'react'
import { dropTicketDash } from '@/lib/categories'
import { searchGuests } from '@/lib/seating'
import type { SeatGuest, SeatTable } from '@/lib/types'

/** Find a guest by name or ticket number and see their table. Up to 8 results. */
export default function GuestSearch({
  guests,
  tables,
  onPick,
  label = 'Find a guest’s table',
}: {
  guests: SeatGuest[]
  tables: SeatTable[]
  onPick(guest: SeatGuest, table?: SeatTable): void
  label?: string
}) {
  const [query, setQuery] = useState('')
  const found = searchGuests(guests, tables, query)
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {label}
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(dropTicketDash(e.target.value))}
          // The scanner's copy has no ticket numbers, so there it's names only.
          placeholder={guests.some((g) => g.ticket) ? 'Name or ticket number' : 'Name'}
          autoComplete="off"
          className="h-10 w-full rounded-lg border-[1.5px] border-line-strong bg-surface px-3 text-[15px] font-medium focus:border-primary focus:outline-none"
        />
      </label>
      {query.trim() && !found.length && <p className="text-sm text-muted">No guest matches.</p>}
      {found.length > 0 && (
        <ul className="flex flex-col gap-1">
          {found.map(({ guest, table }, i) => (
            <li key={guest.ticket || i}>
              <button
                type="button"
                onClick={() => {
                  onPick(guest, table)
                  // A guest with no table opens nothing, so their result stays on screen.
                  if (table) setQuery('')
                }}
                className="flex min-h-10 w-full items-center gap-1 rounded-lg px-2 text-left text-[15px] hover:bg-soft"
              >
                <span className="min-w-0 truncate font-semibold">{guest.name}</span>
                <span className="shrink-0 text-muted">
                  · {guest.ticket && `${guest.ticket} · `}{table ? `Table ${table.name}` : 'Not seated yet'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
