'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { arrivalCounts, categoryCounts, headline, mergeStaff } from '@/lib/display'
import type { Category, LogEntry, LogResult, Room, SeatTable, Ticket } from '@/lib/types'
import GuestList from './GuestList'
import SeatingView from '../seating/SeatingView'
import { seatingGuests, tablesTonight } from '@/lib/seating'
import { removePersonAction } from '../actions'
import { confirmDialog } from '../confirm'
import { toast } from '../toast'
import { personKey } from '@/lib/team'

type Stats = {
  total: number
  named: number
  namedCheckedIn: number
  checkedIn: number
  perStaff: { name: string; count: number }[]
  recent: LogEntry[]
}

const POLL_MS = 10_000

// Tables tonight: one look per table state, shared by the chips and their legend so the two always match.
// Empty and Full use stronger edges and fill than the card's own lines, so they still stand out in the dark theme.
const CHIP = {
  room: 'border-primary text-ink',
  empty: 'border-dashed border-muted/70 text-muted',
  full: 'border-transparent bg-line-strong/70 text-muted',
} as const

const RESULT_TEXT: Record<LogResult, string> = {
  checked_in: '',
  already_checked_in: 'Already used',
  not_found: 'Not a ticket',
  wrong_event: 'Other event',
  event_closed: 'Event closed',
  undone: 'Undone',
}

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

export default function Desk({
  event,
  tickets,
  readOnly,
  categories = [],
  tables = [],
  room,
  owner,
}: {
  event: string
  tickets: Ticket[]
  readOnly: boolean
  categories?: Category[]
  tables?: SeatTable[]
  room?: Room
  /** The super admin: can remove people from "Check-ins by person" (the Team list). */
  owner?: boolean
}) {
  const router = useRouter()
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState('')
  const seen = useRef<number | null>(null)
  const names = useMemo(() => new Map(tickets.map((t) => [t.ticket, t.name])), [tickets])
  const initial = useMemo(() => arrivalCounts(tickets), [tickets])
  // Per category (Adults 412 / 1,000 · Kids 87 / 300), from the ticket list; it refreshes when someone checks in.
  const perCategory = useMemo(() => categoryCounts(categories, tickets), [categories, tickets])
  const mapBox = useRef<HTMLDetailsElement>(null)
  const [lit, setLit] = useState<string | null>(null)
  const litTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(litTimer.current), [])
  // A guest's Table tag: open the floor plan, light that table up for 3 seconds and bring it into view.
  const showTable = (id: string) => {
    const box = mapBox.current
    if (!box) return
    box.open = true
    clearTimeout(litTimer.current)
    setLit(id)
    litTimer.current = setTimeout(() => setLit(null), 3000)
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    requestAnimationFrame(() =>
      box.querySelector(`[data-table-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' }),
    )
  }

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>
    async function load() {
      if (document.visibilityState === 'visible') {
        try {
          const res = await fetch(`/api/dashboard?event=${encodeURIComponent(event)}`, { cache: 'no-store' })
          const body = await res.json()
          if (cancelled) return
          if (!res.ok) throw new Error(body.error ?? 'Couldn’t load')
          setStats(body)
          setError('')
          // Someone checked in at the door: refresh the guest list too.
          if (seen.current !== null && seen.current !== body.checkedIn) router.refresh()
          seen.current = body.checkedIn
        } catch (e) {
          if (!cancelled) setError((e as Error).message)
        }
      }
      if (!cancelled) timer = setTimeout(load, POLL_MS)
    }
    load()
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        clearTimeout(timer)
        load()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [event, router])

  return (
    <>
      {readOnly && (
        <p className="rounded-xl bg-note p-3 text-sm text-note-ink">
          This event is closed, so the list is read-only. Reopen it on Events and QR codes to make changes.
        </p>
      )}
      {/* Real numbers from the start (worked out from the ticket list), so the card never changes size when the refresh lands. */}
      <Arrivals stats={stats ?? initial} error={error} perCategory={perCategory} tables={tables} tickets={tickets} onTable={showTable} />
      {/* Top to bottom: tiles, activity and check-ins, Find a guest (with the picked guest's card), Floor plan. */}
      {/* Two cards of one size, side by side on a computer; each scrolls inside when it fills up. */}
      <div className="grid gap-4 md:grid-cols-2">
        <section aria-labelledby="live" className="flex h-60 min-w-0 flex-col gap-2 rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="live" className="text-lg font-extrabold">
              Live activity
            </h2>
            {stats && stats.recent.length > 0 && <span className="text-[0.8125rem] text-muted">Latest {Math.min(stats.recent.length, 12)}</span>}
          </div>
          <div className="thin-scroll -mr-2 min-h-0 flex-1 overflow-y-auto pr-3" tabIndex={0} role="region" aria-label="Latest actions">
          {!stats ? (
            <p className="text-sm text-muted">Loading…</p>
          ) : stats.recent.length === 0 ? (
            <p className="text-sm text-muted">Scans will appear here as soon as the door opens.</p>
          ) : (
            <ol className="flex flex-col">
              {stats.recent.slice(0, 12).map((r, i) => {
                const ok = r.result === 'checked_in'
                const name = r.ticket ? names.get(r.ticket)?.trim() : ''
                const label = r.ticket ? headline({ ticket: r.ticket, name }) : 'Unreadable code'
                // Ticket number under a name, so the same guest scanned twice is easy to spot.
                const ref = [name && `Ticket ${r.ticket}`, r.method === 'manual' && 'Typed in'].filter(Boolean).join(' · ')
                return (
                  // One line each: name, what happened, who, when.
                  <li key={`${r.time}-${i}`} className="flex items-center gap-2.5 border-b border-line py-1 text-sm last:border-0">
                    <span className={`size-2.5 shrink-0 rounded-full ${ok ? 'bg-ok' : r.result === 'undone' ? 'bg-line-strong' : 'bg-bad'}`} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">
                      <strong className="font-bold">{label}</strong>
                      {(ref || !ok) && (
                        <span className="text-[0.8125rem] text-muted">
                          {' · '}
                          {!ok && <span className={`font-semibold ${r.result === 'undone' ? 'text-ink' : 'text-bad-text'}`}>{RESULT_TEXT[r.result]}</span>}
                          {!ok && ref && ' · '}
                          {ref}
                        </span>
                      )}
                    </span>
                    <span className="max-w-28 shrink-0 truncate text-[0.8125rem] text-muted">{r.staffName || 'Unknown'}</span>
                    <time dateTime={r.time} className="shrink-0 text-[0.8125rem] font-semibold tabular-nums">
                      {time(r.time)}
                    </time>
                  </li>
                )
              })}
            </ol>
          )}
          </div>
        </section>

        <section aria-labelledby="team" className="flex h-60 min-w-0 flex-col gap-2 rounded-2xl border border-line bg-surface p-4">
          <h2 id="team" className="text-lg font-extrabold">
            Check-ins by person
          </h2>
          {!stats ? (
            <p className="text-sm text-muted">Loading…</p>
          ) : stats.perStaff.length === 0 ? (
            <p className="text-sm text-muted">Nobody has checked anyone in yet.</p>
          ) : (
            <ul className="thin-scroll -mr-2 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-3">
              {mergeStaff(stats.perStaff).map((s) => (
                <li key={s.name} className="flex items-center justify-between gap-3 text-[0.9375rem]">
                  <span className="min-w-0 flex-1 truncate">{s.name || 'Unknown'}</span>
                  <strong className="tabular-nums">{s.count}</strong>
                  {owner && s.name && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirmDialog({
                          title: `Remove ${s.name}?`,
                          message: 'They leave this list and the Team list, and are signed out. Their check-ins still count. They can sign in again.',
                          action: 'Remove',
                        })
                        if (!ok) return
                        const r = await removePersonAction(s.name).catch(() => ({ error: 'Couldn’t remove. Try again.' }))
                        if (r.error) return setError(r.error)
                        setStats((x) => x && { ...x, perStaff: x.perStaff.filter((p) => personKey(p.name) !== personKey(s.name)) })
                        toast(`Removed ${s.name}.`)
                      }}
                      aria-label={`Remove ${s.name}`}
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-bad-text"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <GuestList event={event} tickets={tickets} readOnly={readOnly} tables={tables} room={room} categories={categories} onTable={tables.length ? showTable : undefined} />
      {tables.length > 0 && (
        <details ref={mapBox} className="group rounded-2xl border border-line bg-surface p-4">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg text-lg font-extrabold [&::-webkit-details-marker]:hidden">
            Floor plan
            <svg className="text-muted transition-transform duration-200 group-open:rotate-180" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </summary>
          {/* Capped and centred: at full width a 16:10 room is mostly empty floor and pushes the page down. */}
          <div className="mx-auto mt-2 flex max-w-3xl flex-col gap-1.5">
            <SeatingView tables={tables} room={room} guests={seatingGuests(tickets)} search={false} lit={lit} />
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <p className="text-xs text-muted">8/10 means 8 guests are seated there, out of 10 seats. Tap a table to see who sits there.</p>
              {!readOnly && (
                <Link href={`/admin/seating?event=${encodeURIComponent(event)}`} className="shrink-0 rounded-lg text-sm font-bold text-primary hover:underline">
                  Move tables or seat guests →
                </Link>
              )}
            </div>
          </div>
        </details>
      )}
    </>
  )
}

const n = (v: number) => v.toLocaleString('en')

/** The dashboard tiles. One arrivals count: every ticket counts, named or not (a ticket with no name just wasn't given
 *  out by name). Then, when the event has tables, empty tables and free seats, counted from who has arrived. */
function Arrivals({
  stats,
  error,
  perCategory,
  tables,
  tickets,
  onTable,
}: {
  stats: Pick<Stats, 'total' | 'checkedIn'>
  error: string
  perCategory: ReturnType<typeof categoryCounts>
  tables: SeatTable[]
  tickets: Ticket[]
  onTable: (id: string) => void
}) {
  const { total, checkedIn } = stats
  const pct = total ? Math.round((checkedIn / total) * 100) : 0
  const tonight = useMemo(() => tablesTonight(tables, tickets), [tables, tickets])
  // Phones: equal columns in one row, never narrower than 6.5rem. Wider screens: they wrap beside Arrived.
  const tile = 'flex min-w-[6.5rem] flex-[1_1_0] flex-col gap-0.5 rounded-xl border border-line bg-surface px-2.5 py-2 sm:min-w-0 sm:flex-[1_1_9rem] sm:px-3 sm:py-2.5'
  const label = 'text-xs leading-tight font-semibold wrap-anywhere text-muted'
  const big = 'text-xl font-extrabold text-ink tabular-nums sm:text-2xl'
  const pctOf = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0)
  // Label with its percentage on the right, the number, then a thin bar: the same three rows in every tile.
  const head = (text: string, p: number) => (
    <span className="flex items-baseline justify-between gap-2">
      <span className={label}>{text}</span>
      <span className="text-xs font-semibold text-muted tabular-nums">{p}%</span>
    </span>
  )
  const bar = (p: number, name: string, fill = 'bg-primary') => (
    <div role="progressbar" aria-label={name} aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} className="mt-1 h-1.5 overflow-hidden rounded-full bg-soft">
      <div className={`h-full rounded-full ${fill}`} style={{ width: `${p}%` }} />
    </div>
  )
  return (
    <section aria-label="Tonight at a glance" className="flex flex-col gap-2">
      {/* One row that fills the width whatever the number of ticket types; Arrived is twice as wide. */}
      <div className="flex flex-wrap gap-2.5">
        <div className="flex min-w-0 flex-[2_1_16rem] flex-col gap-1 rounded-xl bg-hero px-3 py-2.5 text-hero-ink">
          <span className="flex items-baseline justify-between gap-2 text-xs font-semibold text-hero-muted">
            Arrived <span className="tabular-nums">{pct}%</span>
          </span>
          <p className="text-hero-muted">
            <strong className="text-2xl font-extrabold text-accent tabular-nums">{n(checkedIn)}</strong> of {n(total)} People
          </p>
          <div role="progressbar" aria-label="Arrived" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-hero-line">
            <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
        </div>
        {/* Phones: one row under Arrived (scrolls sideways if there are many ticket types). Wider: the tiles join the row above. */}
        <div className="flex w-full gap-2 overflow-x-auto sm:contents">
          <div className={tile}>
            {head('Not Arrived', 100 - pct)}
            <strong className={big}>{n(total - checkedIn)}</strong>
            {bar(100 - pct, 'Not arrived', 'bg-muted')}
          </div>
          {perCategory.map((c) => (
            <div key={c.letter} className={tile}>
              {head(c.name, pctOf(c.here, c.total))}
              <p className="text-muted">
                <strong className={big}>{n(c.here)}</strong> / {n(c.total)}
              </p>
              {bar(pctOf(c.here, c.total), `${c.name} arrived`)}
            </div>
          ))}
        </div>
      </div>
      {tonight.count > 0 && (
        // Every table for seating a walk-in: ones with guests and room first, then empty, then full. One opens the floor plan.
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p className="flex flex-wrap items-baseline gap-x-3 text-xs text-muted">
              <span className="text-sm font-bold text-ink">Tables tonight</span>
              <span className="tabular-nums">
                <strong className="text-ink">{n(tonight.freeSeats)}</strong> seats free · <strong className="text-ink">{n(tonight.count - tonight.empty.length)}</strong> of {n(tonight.count)} tables in use
              </span>
            </p>
            {/* What the chips look like: each sample is a small chip in the same style as the tables below. */}
            <ul aria-label="Table colours" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
              {([['room', 'Has guests, seats free'], ['empty', 'Empty'], ['full', 'Full']] as const).map(([s, label]) => (
                <li key={s} className="flex items-center gap-1.5">
                  <span aria-hidden="true" className={`h-4 w-6 rounded border ${CHIP[s]}`} />
                  {label}
                </li>
              ))}
            </ul>
          </div>
          {/* Table name big, free seats under it: narrow chips, so a whole room fits on a line or two. */}
          <ul aria-label="Tables" className="grid grid-cols-[repeat(auto-fill,minmax(3.75rem,1fr))] gap-1.5">
            {tonight.all.map(({ table, free, state }) => (
              <li key={table.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => onTable(table.id)}
                  aria-label={`Table ${table.name}, ${state === 'empty' ? `empty, ${free} seats` : state === 'full' ? 'full' : `${free} seats free`}. Show on the floor plan`}
                  className={`flex w-full cursor-pointer flex-col items-center rounded-lg border px-1 py-1 leading-tight transition-colors duration-200 hover:border-accent hover:bg-accent hover:text-accent-ink ${
                    CHIP[state]
                  }`}
                >
                  <span className="max-w-full truncate text-sm font-extrabold">{table.name}</span>
                  <span className="text-[0.6875rem] tabular-nums">{state === 'full' ? 'full' : `${free} free`}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {error && <p className="text-sm text-bad-text">Last update failed. Showing the latest numbers we have.</p>}
    </section>
  )
}
