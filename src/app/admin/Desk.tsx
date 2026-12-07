'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { arrivalCounts, categoryCounts, headline, mergeStaff } from '@/lib/display'
import type { Category, LogEntry, LogResult, SeatTable, Ticket } from '@/lib/types'
import GuestList from './GuestList'
import SeatingView from '../seating/SeatingView'
import { seatingGuests } from '@/lib/seating'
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
  owner,
}: {
  event: string
  tickets: Ticket[]
  readOnly: boolean
  categories?: Category[]
  tables?: SeatTable[]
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
      <Arrivals stats={stats ?? initial} error={error} perCategory={perCategory} />
      <div className="flex flex-wrap items-start gap-5">
        <GuestList event={event} tickets={tickets} readOnly={readOnly} tables={tables} />
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-5">
          <section aria-labelledby="live" className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="live" className="text-lg font-extrabold">
                Action log
              </h2>
              {stats && stats.recent.length > 0 && <span className="text-[13px] text-muted">Latest {Math.min(stats.recent.length, 12)} actions</span>}
            </div>
            {/* Fixed height, scrolls inside: new scans never push the cards below it down. */}
            <div className="thin-scroll -mr-2 h-80 overflow-y-auto pr-3" tabIndex={0} role="region" aria-label="Latest actions">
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
                    // Two lines that line up across the row: name | time, then what happened | who did it.
                    <li key={`${r.time}-${i}`} className="flex items-start gap-3 border-b border-line py-3 last:border-0">
                      <span className={`mt-[7px] size-2.5 shrink-0 rounded-full ${ok ? 'bg-ok' : r.result === 'undone' ? 'bg-line-strong' : 'bg-bad'}`} aria-hidden="true" />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <strong className="truncate text-[15px] leading-6">{label}</strong>
                        {(ref || !ok) && (
                          <span className="text-[13px] leading-5 text-muted">
                            {!ok && (
                              <span className={`font-semibold ${r.result === 'undone' ? 'text-ink' : 'text-bad-text'}`}>{RESULT_TEXT[r.result]}</span>
                            )}
                            {!ok && ref && ' · '}
                            {ref}
                          </span>
                        )}
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-0.5 text-[13px]">
                        <time dateTime={r.time} className="leading-6 font-semibold tabular-nums">
                          {time(r.time)}
                        </time>
                        <span className="max-w-28 truncate leading-5 text-muted">by {r.staffName || 'Unknown'}</span>
                      </span>
                    </li>
                  )
                })}
              </ol>
            )}
            </div>
          </section>

          <section aria-labelledby="team" className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <h2 id="team" className="text-lg font-extrabold">
              Check-ins by person
            </h2>
            {!stats ? (
              <p className="text-sm text-muted">Loading…</p>
            ) : stats.perStaff.length === 0 ? (
              <p className="text-sm text-muted">Nobody has checked anyone in yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {mergeStaff(stats.perStaff).map((s) => (
                  <li key={s.name} className="flex items-center justify-between gap-3 text-[15px]">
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
      </div>
      {tables.length > 0 && (
        <section aria-labelledby="seating" className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <h2 id="seating" className="text-lg font-extrabold">
            Seating
          </h2>
          <SeatingView tables={tables} guests={seatingGuests(tickets)} />
        </section>
      )}
    </>
  )
}

function Arrivals({
  stats,
  error,
  perCategory,
}: {
  stats: Pick<Stats, 'total' | 'named' | 'namedCheckedIn' | 'checkedIn'>
  error: string
  perCategory: ReturnType<typeof categoryCounts>
}) {
  // With names entered, "expected" means named guests; otherwise every printed ticket.
  const expected = stats.named || stats.total
  const arrived = stats.named ? stats.namedCheckedIn : stats.checkedIn
  const walkIns = stats.checkedIn - stats.namedCheckedIn
  const pct = expected ? Math.round((arrived / expected) * 100) : 0
  return (
    <section aria-label="Arrivals" className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <p className="text-base text-muted">
        <strong className="text-4xl font-extrabold text-ink tabular-nums">{arrived.toLocaleString('en')}</strong> of {expected.toLocaleString('en')}{' '}
        {stats.named ? 'expected guests have arrived' : 'tickets checked in'}
      </p>
      <div role="progressbar" aria-label="Arrived" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-2.5 overflow-hidden rounded-full bg-soft">
        <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      {/* One row on every width: number over label on phones, inline from sm up. */}
      <div className="flex gap-3 text-xs leading-tight text-muted sm:gap-8 sm:text-sm">
        {stats.named > 0 && (
          <span className="flex flex-1 flex-col sm:block sm:flex-none">
            <strong className="text-base text-ink sm:text-sm">{stats.named - stats.namedCheckedIn}</strong> still to arrive
          </span>
        )}
        {stats.named > 0 && (
          <span className="flex flex-1 flex-col sm:block sm:flex-none">
            <strong className="text-base text-ink sm:text-sm">{walkIns}</strong> checked in without a name
          </span>
        )}
        <span className="flex flex-1 flex-col sm:block sm:flex-none">
          <strong className="text-base text-ink sm:text-sm">{stats.checkedIn}</strong> checked in altogether
        </span>
      </div>
      {perCategory.length > 0 && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-2.5 text-sm text-muted">
          {perCategory.map((c) => (
            <span key={c.letter} className="whitespace-nowrap">
              {c.name} <strong className="text-ink tabular-nums">{c.here.toLocaleString('en')}</strong> / {c.total.toLocaleString('en')}
            </span>
          ))}
        </p>
      )}
      {error && <p className="text-sm text-bad-text">Last update failed. Showing the latest numbers we have.</p>}
    </section>
  )
}
