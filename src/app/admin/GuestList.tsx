'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useId, useRef, useState, useTransition } from 'react'
import { manualCheckInAction, undoCheckInAction, updateTicketAction } from '../actions'
import { dropTicketDash } from '@/lib/categories'
import { headline, type TicketFilter } from '@/lib/display'
import { guestMatches, tableName } from '@/lib/seating'
import type { Category, Room, SeatTable, Ticket } from '@/lib/types'
import Pager from './Pager'
import GuestCard from './GuestCard'
import { groupCounts, groupKey } from '@/lib/groups'
import { confirmDialog } from '../confirm'
import { toast } from '../toast'

type Filter = TicketFilter
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Everyone' },
  { id: 'out', label: 'Not arrived' },
  { id: 'in', label: 'Arrived' },
  { id: 'notgiven', label: 'No name' },
]
export const fmt = (iso: string) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '')

export type Act = (fn: () => Promise<{ error?: string; message?: string; result?: string }>, done: string, after?: () => void) => void

/** Runs a guest action: shows its error, or a toast and a refresh when it worked. Shared by the rows and the card. */
export function useGuestAction() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const act: Act = (fn, done, after) =>
    start(async () => {
      setError('')
      try {
        const r = await fn()
        if (r.error) return setError(r.error)
        if (r.result && r.result !== 'checked_in') return setError(r.message ?? 'Not checked in')
        after?.()
        toast(done)
        router.refresh()
      } catch {
        setError('Couldn’t save. Check the connection and try again.')
      }
    })
  return { act, pending, error }
}

export default function GuestList({
  event,
  tickets,
  readOnly,
  tables = [],
  room,
  categories = [],
  onTable,
}: {
  event: string
  tickets: Ticket[]
  readOnly: boolean
  tables?: SeatTable[]
  room?: Room
  categories?: Category[]
  /** Given: a guest's Table tag is a button that shows that table on the floor plan. */
  onTable?: (tableId: string) => void
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(10)
  // A ticket number, looked up again on every render: after a refresh the card shows the guest as they are now.
  const [picked, setPicked] = useState<string | null>(null)
  const pickedTicket = picked ? tickets.find((t) => t.ticket === picked) : undefined

  const q = query.trim().toLowerCase()
  const matches = guestMatches(tickets, tables, query, filter)
  const groups = groupCounts(tickets)
  // The list refreshes as people arrive; stay on a page that still exists.
  const current = Math.min(page, Math.max(0, Math.ceil(matches.length / size) - 1))
  const shown = matches.slice(current * size, current * size + size)

  return (
    <section aria-labelledby="find" className="flex min-w-0 flex-col gap-2.5 max-sm:w-full">
      <h2 id="find" className="text-lg font-extrabold">
        Find a guest
      </h2>
      <label className="relative block">
        <span className="sr-only">Search by name, ticket number or table</span>
        <svg className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-primary" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(dropTicketDash(e.target.value))
            setPage(0)
          }}
          placeholder="Name, ticket number or table"
          className="h-12 w-full rounded-xl border-2 border-line-strong bg-surface pr-4 pl-11 text-base font-semibold transition-shadow duration-200 focus:border-primary focus:ring-4 focus:ring-accent/40 focus:outline-none"
        />
      </label>
      {/* One row; on the narrowest phones (320px) it scrolls sideways instead of wrapping. */}
      <fieldset className="-m-1 flex min-w-0 gap-1 overflow-x-auto p-1 [scrollbar-width:none] sm:gap-2">
        <legend className="sr-only">Show</legend>
        {FILTERS.map((f) => (
          <label
            key={f.id}
            className={`flex h-8 flex-auto shrink-0 cursor-pointer items-center justify-center rounded-full border px-1.5 text-xs font-semibold whitespace-nowrap sm:flex-none sm:px-3 sm:text-[0.8125rem] transition-colors duration-200 has-focus-visible:outline-3 has-focus-visible:outline-ring ${
              filter === f.id ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong bg-surface hover:bg-soft'
            }`}
          >
            <input type="radio" name="filter" value={f.id} checked={filter === f.id}
              onChange={() => {
                setFilter(f.id)
                setPage(0)
              }}
              className="sr-only"
            />
            {f.label}
          </label>
        ))}
      </fieldset>

      {/* Computers: the list and the picked guest's card side by side. Phones: the card under the list. */}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div className="flex min-w-0 flex-col gap-2">
          {matches.length === 0 ? (
            <p className="rounded-2xl border border-line bg-surface p-4 text-muted">
              No guests match{q ? ` “${query}”` : ''}.{' '}
              <button
                className="font-semibold text-primary underline"
                onClick={() => {
                  setQuery('')
                  setFilter('all')
                }}
              >
                Show everyone
              </button>
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
              {/* One list with thin lines between guests, not a card each: more guests on screen. */}
              {shown.map((t) => (
                <Guest
                  key={t.ticket}
                  event={event}
                  t={t}
                  group={groups.get(groupKey(t.name))}
                  readOnly={readOnly}
                  table={tableName(tables, t.tableId)}
                  onTable={onTable}
                  picked={t.ticket === picked}
                  onPick={() => setPicked(t.ticket)}
                />
              ))}
            </ul>
          )}
          {matches.length > 0 && (
            <Pager
              page={current}
              size={size}
              total={matches.length}
              onPage={setPage}
              onSize={(s) => {
                setSize(s)
                setPage(0)
              }}
            />
          )}
        </div>
        {pickedTicket ? (
          <GuestCard
            key={pickedTicket.ticket}
            event={event}
            t={pickedTicket}
            tables={tables}
            room={room}
            tickets={tickets}
            categories={categories}
            group={groups.get(groupKey(pickedTicket.name))}
            readOnly={readOnly}
            onClose={() => setPicked(null)}
          />
        ) : (
          <p className="hidden rounded-2xl border border-dashed border-line-strong p-4 text-center text-muted lg:block">
            Click a guest to see their table and check them in.
          </p>
        )}
      </div>
    </section>
  )
}

/** The â‹¯ menu: Edit, then Undo check-in or Remove name. Shared by the rows and the card. */
export function GuestMenu({ event, t, act, pending, onEdit, tone = 'light' }: { event: string; t: Ticket; act: Act; pending: boolean; onEdit: () => void; tone?: 'light' | 'hero' }) {
  const label = headline(t)
  const menuId = useId()
  const moreRef = useRef<HTMLButtonElement>(null)
  // Stable, so the scroll listener added when the menu opens can be removed when it closes.
  const hideMenu = useCallback(() => document.getElementById(menuId)?.hidePopover(), [menuId])
  // Popovers sit in the top layer: put the menu under its â‹¯ button, right-aligned, kept on screen.
  const placeMenu = (menu: HTMLElement) => {
    const r = moreRef.current?.getBoundingClientRect()
    if (!r) return
    menu.style.top = `${r.bottom + 6}px`
    menu.style.left = `${Math.max(8, Math.min(r.right - menu.offsetWidth, window.innerWidth - menu.offsetWidth - 8))}px`
  }
  const item = 'flex w-full items-center rounded-lg px-3 py-2.5 text-left text-[0.9375rem] font-semibold hover:bg-soft'
  return (
    <>
      <button
        ref={moreRef}
        type="button"
        popoverTarget={menuId}
        disabled={pending}
        aria-label={`More for ${label}${t.name.trim() ? `, ticket ${t.ticket}` : ''}`}
        className={`flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors duration-200 disabled:opacity-60 ${
          tone === 'hero' ? 'border-hero-line text-hero-ink hover:bg-hero-line' : 'border-line-strong text-ink hover:bg-soft'
        }`}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      <div
        id={menuId}
        popover="auto"
        // Placed once when it opens, so scrolling closes it rather than leaving it behind.
        onToggle={(e) => {
          if (e.newState === 'open') {
            placeMenu(e.currentTarget)
            window.addEventListener('scroll', hideMenu, { capture: true, passive: true })
          } else window.removeEventListener('scroll', hideMenu, { capture: true })
        }}
        className="inset-auto m-0 w-52 rounded-xl border border-line-strong bg-surface p-1.5 text-ink shadow-[0_18px_40px_-16px_rgb(0_0_0/0.55)]"
      >
        <button
          type="button"
          onClick={() => {
            hideMenu()
            onEdit()
          }}
          className={item}
        >
          Edit
        </button>
        {t.checkedInAt ? (
          <button
            type="button"
            onClick={async () => {
              hideMenu()
              if (await confirmDialog({ title: 'Undo check-in?', message: `${label} will need to be checked in again.`, action: 'Undo check-in' }))
                act(() => undoCheckInAction(event, t.ticket), `Undid the check-in for ${label}.`)
            }}
            className={`${item} text-bad-text`}
          >
            Undo check-in
          </button>
        ) : (
          t.name && (
            <button
              type="button"
              onClick={async () => {
                hideMenu()
                if (
                  await confirmDialog({
                    title: `Remove ${t.name}?`,
                    message: `Ticket ${t.ticket} becomes “Not given” and their details are cleared.`,
                    action: 'Remove',
                  })
                )
                  act(() => updateTicketAction(event, t.ticket, { name: '', info: '', notes: '', clearExtra: true }), `Ticket ${t.ticket} is free again.`)
              }}
              className={`${item} text-bad-text`}
            >
              Remove name
            </button>
          )
        )}
      </div>
    </>
  )
}

/** Name and notes for one ticket. Shared by the rows and the card. */
export function EditGuest({ event, t, act, pending, error, onCancel }: { event: string; t: Ticket; act: Act; pending: boolean; error: string; onCancel: () => void }) {
  const [draft, setDraft] = useState({ name: t.name, notes: t.notes })
  const btn = 'h-9 rounded-lg px-3.5 text-sm font-semibold transition-colors duration-200 disabled:opacity-60'
  return (
    <div className="flex flex-col gap-3 rounded-xl border-2 border-primary bg-surface p-4 text-ink">
      <span className="text-[0.9375rem] font-extrabold tabular-nums">Ticket {t.ticket}</span>
      <div className="grid gap-3 sm:grid-cols-2">
        {(['name', 'notes'] as const).map((k) => (
          <label key={k} className="flex flex-col gap-1.5 text-sm font-bold capitalize">
            {k}
            <input
              value={draft[k]}
              autoComplete="off"
              autoFocus={k === 'name'}
              onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
              className="h-10 rounded-lg border border-line-strong bg-surface px-3 text-[0.9375rem] font-medium focus:border-primary focus:outline-none"
            />
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          disabled={pending}
          onClick={() => act(() => updateTicketAction(event, t.ticket, draft), `Saved ${headline({ ticket: t.ticket, name: draft.name })}.`, onCancel)}
          className={`${btn} bg-accent text-accent-ink hover:bg-accent-hover`}
        >
          {pending ? 'Saving…' : 'Save'}
        </button>
        <button disabled={pending} onClick={onCancel} className={`${btn} border border-line-strong hover:bg-soft`}>
          Cancel
        </button>
        {error && (
          <span role="alert" className="text-sm font-semibold text-bad-text">
            {error}
          </span>
        )}
      </div>
    </div>
  )
}

function Guest({
  event,
  t,
  group,
  readOnly,
  table = '',
  onTable,
  picked,
  onPick,
}: {
  event: string
  t: Ticket
  group?: { total: number; here: number }
  readOnly: boolean
  table?: string
  onTable?: (tableId: string) => void
  picked: boolean
  onPick: () => void
}) {
  const [editing, setEditing] = useState(false)
  const { act, pending, error } = useGuestAction()
  const label = headline(t)
  const btn = 'h-8 rounded-lg px-3 text-[0.8125rem] font-semibold transition-colors duration-200 disabled:opacity-60'

  if (editing)
    return (
      <li>
        <EditGuest event={event} t={t} act={act} pending={pending} error={error} onCancel={() => setEditing(false)} />
      </li>
    )

  return (
    <li className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 ${picked ? 'bg-primary/10 shadow-[inset_3px_0_0_var(--color-primary)]' : ''}`}>
      {/* The ticket number is what volunteers match against the paper ticket, so it leads, big. Clicking opens the card. */}
      <button type="button" onClick={onPick} aria-label={`Ticket ${t.ticket}: open card`} aria-current={picked ? true : undefined} className="min-w-14 shrink-0 cursor-pointer text-left whitespace-nowrap text-base font-extrabold tabular-nums hover:text-primary">
        {t.ticket}
      </button>
      <span className="flex min-w-0 flex-[1_1_180px] flex-col">
        <span className={`text-sm wrap-break-word ${t.name ? 'font-bold' : 'font-medium text-muted'}`}>
          {/* Says which ticket: several guests can share a name, or have none yet. */}
          <button type="button" onClick={onPick} tabIndex={-1} aria-label={`${t.name || 'No name yet'}, ticket ${t.ticket}: open card`} className="cursor-pointer text-left hover:underline">
            {t.name || 'No name yet'}
          </button>
          {group && group.total > 1 && (
            <span className="ml-1.5 inline-block rounded-full bg-soft px-2 align-middle text-[0.6875rem] leading-5 font-semibold whitespace-nowrap text-muted">
              Group of {group.total}, {group.here} here
            </span>
          )}
          {table &&
            (onTable ? (
              <button
                type="button"
                onClick={() => onTable(t.tableId)}
                aria-label={`Show table ${table} on the floor plan`}
                className="ml-1.5 inline-block rounded-full bg-soft px-2 align-middle text-[0.6875rem] leading-5 font-semibold whitespace-nowrap text-muted transition-colors duration-200 hover:bg-accent hover:text-accent-ink"
              >
                Table {table}
              </button>
            ) : (
              <span className="ml-1.5 inline-block rounded-full bg-soft px-2 align-middle text-[0.6875rem] leading-5 font-semibold whitespace-nowrap text-muted">
                Table {table}
              </span>
            ))}
        </span>
        <span className={`text-xs ${t.checkedInAt ? 'font-semibold text-ok-text' : 'text-muted'}`}>
          {t.checkedInAt
            ? `Arrived ${fmt(t.checkedInAt)}, checked in by ${t.checkedInBy || 'someone'}${t.method === 'manual' ? ' (by hand)' : ''}`
            : 'Not arrived yet'}
        </span>
        {error && (
          <span role="alert" className="text-sm font-semibold text-bad-text">
            {error}
          </span>
        )}
      </span>
      {!readOnly && (
        <span className="flex items-center gap-2">
          {/* Check in is the Desk's main action, so it stays out of the menu. */}
          {!t.checkedInAt && (
            <button
              disabled={pending}
              onClick={() => act(() => manualCheckInAction(event, t.ticket), `Checked in ${label}.`)}
              aria-label={`Check in ${label}${t.name.trim() ? `, ticket ${t.ticket}` : ''}`}
              className={`${btn} bg-accent font-bold text-accent-ink hover:bg-accent-hover`}
            >
              {pending ? 'Checking in…' : 'Check in'}
            </button>
          )}
          <GuestMenu event={event} t={t} act={act} pending={pending} onEdit={() => setEditing(true)} />
        </span>
      )}
    </li>
  )
}
