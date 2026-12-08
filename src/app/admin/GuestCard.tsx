'use client'

import { useEffect, useRef, useState } from 'react'
import { manualCheckInAction } from '../actions'
import FloorMap from '../seating/FloorMap'
import { categoryOf } from '@/lib/categories'
import { checkInLabel, headline } from '@/lib/display'
import { arrivedByTable, roomOf } from '@/lib/seating'
import type { Category, Room, SeatTable, Ticket } from '@/lib/types'
import { EditGuest, GuestMenu, fmt, useGuestAction } from './GuestList'

const none = () => {}

/** The picked guest on the Desk: who they are, where they sit (and how full that table is tonight), and a big Check in. */
export default function GuestCard({
  event,
  t,
  tables,
  room,
  tickets,
  categories,
  group,
  readOnly,
  onClose,
}: {
  event: string
  t: Ticket
  tables: SeatTable[]
  room?: Room
  tickets: Ticket[]
  categories: Category[]
  group?: { total: number; here: number }
  readOnly: boolean
  onClose: () => void
}) {
  const [editing, setEditing] = useState(false)
  const { act, pending, error } = useGuestAction()
  const heading = useRef<HTMLHeadingElement>(null)
  // Opened (it's keyed by ticket): move focus here and bring it into view. On a phone the card is under the list,
  // off screen; a keyboard user would otherwise Tab through every row to reach it.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    heading.current?.closest('section')?.scrollIntoView({
      block: 'nearest',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
  }, [])
  const label = headline(t)
  const type = categoryOf({ categories }, t.ticket)?.name
  const table = tables.find((x) => x.id === t.tableId && x.shape !== 'stage')
  const arrived = arrivedByTable(tables, tickets)
  const taken = table ? (arrived.get(table.id) ?? 0) : 0

  if (editing) return <EditGuest event={event} t={t} act={act} pending={pending} error={error} onCancel={() => setEditing(false)} />

  return (
    <section aria-labelledby="card-name" className="flex min-w-0 flex-col gap-4 rounded-2xl bg-hero p-4 text-hero-ink sm:p-5 lg:sticky lg:top-6">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-hero-muted tabular-nums">
            Ticket {t.ticket}
            {type ? `, ${type}` : ''}
          </p>
          <h3 id="card-name" ref={heading} tabIndex={-1} className={`text-3xl font-extrabold tracking-tight wrap-anywhere outline-none ${t.name ? '' : 'text-hero-muted'}`}>
            {t.name || 'No name yet'}
          </h3>
          {group && group.total > 1 && (
            <p className="mt-0.5 text-sm text-hero-muted">
              Group of {group.total}, {group.here} here
            </p>
          )}
        </div>
        {!readOnly && <GuestMenu event={event} t={t} act={act} pending={pending} onEdit={() => setEditing(true)} tone="hero" />}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-hero-muted transition-colors duration-200 hover:bg-hero-line hover:text-hero-ink"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      {table && (
        <div className="flex flex-col gap-3 rounded-xl bg-black/15 p-3">
          <div className="min-w-0">
            <p className="text-sm text-hero-muted">Sit at</p>
            <p className="text-4xl leading-none font-extrabold text-accent wrap-anywhere">Table {table.name}</p>
            <p className="mt-1.5 text-sm text-hero-muted">
              {taken} of {table.seats} seats taken tonight, {Math.max(0, table.seats - taken)} free
            </p>
          </div>
          {/* A picture of where they sit; the words above say it all, so it's hidden from screen readers and Tab. */}
          <div inert aria-hidden="true">
            <FloorMap tables={tables} counts={arrived} selected={table.id} onOpen={none} mini room={roomOf(room)} />
          </div>
        </div>
      )}

      {t.checkedInAt ? (
        <p className="rounded-xl bg-black/15 px-4 py-3 font-semibold">
          Arrived {fmt(t.checkedInAt)}, checked in by {t.checkedInBy || 'someone'}
          {t.method === 'manual' ? ' (by hand)' : ''}
        </p>
      ) : (
        !readOnly && (
          <button
            type="button"
            disabled={pending}
            onClick={() => act(() => manualCheckInAction(event, t.ticket), `Checked in ${label}.`)}
            className="h-14 cursor-pointer rounded-xl bg-accent text-lg font-extrabold text-accent-ink transition-opacity duration-200 hover:opacity-90 disabled:opacity-60"
          >
            {pending ? 'Checking in…' : checkInLabel(t)}
          </button>
        )
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-surface px-3 py-2 text-sm font-semibold text-bad-text">
          {error}
        </p>
      )}
    </section>
  )
}
