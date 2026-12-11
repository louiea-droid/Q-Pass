'use client'

import { useEffect, useRef, useState } from 'react'
import { seatGuestAction, updateTicketAction } from '../../actions'
import Pager from '../Pager'
import GiveTickets, { GiveButton } from './GiveTickets'
import { groupCounts, groupKey } from '@/lib/groups'
import { dropTicketDash } from '@/lib/categories'
import { isGiven, matchTicket, type TicketFilter } from '@/lib/display'
import { ticketChanges, type TicketCells as Fields } from '@/lib/columns'
import { realTables, seatedCounts, tableName } from '@/lib/seating'
import type { Category, GuestColumn, SeatTable, Ticket } from '@/lib/types'
import { confirmDialog } from '../../confirm'
import { toast } from '../../toast'

type Col = string
type RowState = 'saving' | 'saved' | 'error'

const extraKey = (id: string) => `x:${id}`

/** Name, the event's own columns, then Note. */
const tableColumns = (columns: GuestColumn[]): { key: Col; label: string; width: string }[] => [
  { key: 'name', label: 'Name', width: 'min-w-48' },
  ...columns.map((c) => ({ key: extraKey(c.id), label: c.name, width: 'min-w-40' })),
  { key: 'notes', label: 'Note', width: 'min-w-32' },
]
const FILTERS: { id: TicketFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'given', label: 'Given' },
  { id: 'notgiven', label: 'Not given' },
  { id: 'in', label: 'Checked in' },
]

const fields = (t: Ticket, columns: GuestColumn[]): Fields => ({
  name: t.name, info: t.info, notes: t.notes,
  ...Object.fromEntries(columns.map((c) => [extraKey(c.id), t.extra?.[c.id] ?? ''])),
})
const same = (a?: Fields, b?: Fields) => !a || !b || Object.keys({ ...a, ...b }).every((k) => (a[k] ?? '') === (b[k] ?? ''))
const byTicket = (tickets: Ticket[], columns: GuestColumn[]) => Object.fromEntries(tickets.map((t) => [t.ticket, fields(t, columns)]))
const fmt = (iso: string) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '')

export default function TicketsTable({
  event,
  tickets,
  readOnly,
  categories = [],
  columns = [],
  tables = [],
}: {
  event: string
  tickets: Ticket[]
  readOnly: boolean
  categories?: Category[]
  columns?: GuestColumn[]
  tables?: SeatTable[]
}) {
  const COLS = tableColumns(columns)
  const [draft, setDraft] = useState<Record<string, Fields>>(() => byTicket(tickets, columns))
  const [saved, setSaved] = useState<Record<string, Fields>>(draft)
  // Fresh data from the server (after "Import names" or a refresh): take it, except on rows being edited right now.
  const [seen, setSeen] = useState(tickets)
  // Tables picked on this page, by ticket, until fresh data from the server has them.
  const [seats, setSeats] = useState<Record<string, string>>({})
  if (tickets !== seen) {
    setSeen(tickets)
    setSeats({})
    const fresh = byTicket(tickets, columns)
    setDraft((d) => Object.fromEntries(tickets.map((t) => [t.ticket, same(d[t.ticket], saved[t.ticket]) ? fresh[t.ticket] : d[t.ticket]])))
    setSaved(fresh)
  }
  const [rowState, setRowState] = useState<Record<string, RowState>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<TicketFilter>('all')
  const [letter, setLetter] = useState('') // '' = every category
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(10)
  const [giving, setGiving] = useState(false)
  // The bigger note editor: a native popover (top layer, so the scrolling table can't clip it).
  const [pop, setPop] = useState<{ ticket: string; top: number; left: number } | null>(null)
  const popRef = useRef<HTMLDivElement>(null)
  // A mouse press focuses the cell before the button comes up; opening the box then would close it again at once
  // (the release lands outside it). So a click opens it on click, and focus opens it only from the keyboard.
  const pressing = useRef(false)
  useEffect(() => {
    if (!pop) return
    popRef.current?.showPopover()
    popRef.current?.querySelector('textarea')?.focus()
  }, [pop])
  // A note too long for its cell moves into the bigger editor, just below the cell.
  function growNote(ticket: string, el: HTMLInputElement) {
    if (el.scrollWidth <= el.clientWidth) return
    const r = el.getBoundingClientRect()
    setPop({ ticket, top: r.bottom + 6, left: Math.max(8, Math.min(r.left, innerWidth - 296)) })
  }

  // Filter on what's saved, and keep a row with unsaved typing: otherwise typing a name under "Not given"
  // would hide the row mid-word, and its input with it, before the edit is saved.
  const rows = tickets.map((t) => ({ ...t, ...saved[t.ticket], tableId: seats[t.ticket] ?? t.tableId }))
  const seatable = realTables(tables)
  const counts = seatedCounts(rows.filter(isGiven), tables)
  const matches = rows.filter((t) => !same(draft[t.ticket], saved[t.ticket]) || matchTicket(t, query, filter, letter))
  const pages = Math.max(1, Math.ceil(matches.length / size))
  const current = Math.min(page, pages - 1)
  const shown = matches.slice(current * size, current * size + size)
  const given = rows.filter(isGiven).length
  const groups = groupCounts(rows)

  // Wider than its box (extra columns on a laptop): scroll sideways instead of clipping the last columns off.
  const boxRef = useRef<HTMLDivElement>(null)
  const tableRef = useRef<HTMLTableElement>(null)
  const [wide, setWide] = useState(false)
  const drag = useRef<{ x: number; left: number } | null>(null) // hold-and-drag sideways scrolling
  const hasRows = matches.length > 0
  useEffect(() => {
    const box = boxRef.current, table = tableRef.current
    if (!box || !table) return
    const measure = () => setWide(table.offsetWidth > box.clientWidth + 1)
    const watch = new ResizeObserver(measure)
    watch.observe(box)
    watch.observe(table)
    return () => watch.disconnect()
  }, [hasRows]) // the table is gone while a search matches nothing; watch it again when it's back

  // The Name column grows to fit the widest name, measured in the boxes' own font (ALDWIN is wider than aldwin).
  // All names, as typed, so it widens while typing and doesn't jump when paging. At most 360px of text.
  const [namePx, setNamePx] = useState(0)
  useEffect(() => {
    const input = tableRef.current?.querySelector<HTMLInputElement>('tbody td input')
    const ctx = input && document.createElement('canvas').getContext('2d')
    if (!input || !ctx) return
    ctx.font = getComputedStyle(input).font
    const widest = Object.values(draft).reduce((w, d) => (d.name ? Math.max(w, ctx.measureText(d.name).width) : w), 0)
    setNamePx(Math.min(360, Math.ceil(widest)))
  }, [draft, hasRows])
  // 1.75rem = the cell's and the box's padding; never narrower than 12rem.
  const nameWidth = namePx ? `max(12rem, calc(${namePx}px + 1.75rem))` : undefined

  // After "Give tickets": show the new names at once, already saved.
  function given_(numbers: string[], name: string, info: string) {
    const apply = (x: Record<string, Fields>) => {
      const next = { ...x }
      for (const n of numbers) next[n] = { ...next[n], name, ...(info && { info }) }
      return next
    }
    setDraft(apply)
    setSaved(apply)
    setRowState((x) => ({ ...x, ...Object.fromEntries(numbers.map((n) => [n, 'saved' as const])) }))
    setQuery(name)
    setFilter('all')
    setPage(0)
  }

  async function save(ticket: string) {
    const d = draft[ticket], s = saved[ticket]
    // Nothing to save (e.g. Escape put it back): clear a "Not saved" left from an earlier try.
    if (same(d, s)) return setRowState((x) => (x[ticket] === 'error' ? { ...x, [ticket]: 'saved' } : x))
    setRowState((r) => ({ ...r, [ticket]: 'saving' }))
    try {
      // Only the fields that changed, so this never writes back stale values over someone else's edit.
      const r = await updateTicketAction(event, ticket, ticketChanges(d, s))
      if (r.error) throw new Error(r.error)
      setSaved((x) => ({ ...x, [ticket]: d }))
      setRowState((x) => ({ ...x, [ticket]: 'saved' }))
      setErrors((x) => {
        const rest = { ...x }
        delete rest[ticket]
        return rest
      })
    } catch (e) {
      setRowState((x) => ({ ...x, [ticket]: 'error' }))
      setErrors((x) => ({ ...x, [ticket]: (e as Error).message || 'Couldn’t save' }))
    }
  }

  // The Table cell: seats this one ticket, the same way the Floor plan page does. Over the seat count is allowed, with a warning.
  async function seat(ticket: string, tableId: string) {
    const before = rows.find((r) => r.ticket === ticket)?.tableId ?? ''
    setSeats((x) => ({ ...x, [ticket]: tableId }))
    setRowState((x) => ({ ...x, [ticket]: 'saving' }))
    const r = await seatGuestAction(event, [ticket], tableId).catch(() => ({ error: 'Couldn’t save. Check the connection and try again.' }))
    if (r.error) {
      setSeats((x) => ({ ...x, [ticket]: before }))
      setRowState((x) => ({ ...x, [ticket]: 'error' }))
      setErrors((x) => ({ ...x, [ticket]: r.error! }))
      return
    }
    setRowState((x) => ({ ...x, [ticket]: 'saved' }))
    setErrors((x) => {
      const rest = { ...x }
      delete rest[ticket]
      return rest
    })
    const table = seatable.find((x) => x.id === tableId)
    const now = (counts.get(tableId) ?? 0) + 1 // counted before this change
    if (table && now > table.seats) toast(`Table ${table.name} now has ${now} guests for ${table.seats} seats.`)
  }

  // "Ungive": clear the person's name, address, notes and extra columns so the ticket is free again.
  async function remove(t: { ticket: string; name: string }) {
    const ok = await confirmDialog({
      title: `Remove ${t.name}?`,
      message: `Ticket ${t.ticket} becomes “Not given” and their details are cleared.`,
      action: 'Remove',
    })
    if (!ok) return
    const blank = Object.fromEntries(COLS.map((c) => [c.key, ''])) as Fields
    setRowState((x) => ({ ...x, [t.ticket]: 'saving' }))
    try {
      const r = await updateTicketAction(event, t.ticket, { name: '', info: '', notes: '', clearExtra: true })
      if (r.error) throw new Error(r.error)
      setDraft((x) => ({ ...x, [t.ticket]: blank }))
      setSaved((x) => ({ ...x, [t.ticket]: blank }))
      setRowState((x) => ({ ...x, [t.ticket]: 'saved' }))
      toast(`Ticket ${t.ticket} is free again.`)
    } catch (e) {
      setRowState((x) => ({ ...x, [t.ticket]: 'error' }))
      setErrors((x) => ({ ...x, [t.ticket]: (e as Error).message || 'Couldn’t remove' }))
    }
  }

  function edit(ticket: string, col: Col, value: string) {
    setDraft((d) => ({ ...d, [ticket]: { ...d[ticket], [col]: value } }))
  }

  // Enter moves to the same column in the next row, for quick typing while handing tickets out.
  function next(ticket: string, col: Col) {
    const i = shown.findIndex((t) => t.ticket === ticket)
    const nextRow = shown[i + 1]
    if (nextRow) document.getElementById(`${col}-${nextRow.ticket}`)?.focus()
    else (document.activeElement as HTMLElement | null)?.blur()
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5 lg:min-h-0 lg:flex-1">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <p className="text-base text-muted">
            <strong className="text-2xl font-extrabold text-ink tabular-nums">{given.toLocaleString('en')}</strong> of{' '}
            {rows.length.toLocaleString('en')} tickets given
          </p>
        </div>
        {readOnly ? (
          <p className="rounded-lg bg-note px-3 py-1.5 text-sm text-note-ink">This event is closed, so tickets are read-only.</p>
        ) : (
          <GiveButton
            onClick={() => {
              setGiving(true)
            }}
          />
        )}
      </div>

      {giving && <GiveTickets event={event} rows={rows} onGiven={given_} onClose={() => setGiving(false)} onDone={toast} />}

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-[1_1_260px]">
          <span className="sr-only">Search by name, ticket number or details</span>
          <svg className="pointer-events-none absolute top-2.5 left-3 text-muted" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
            placeholder="Search name, number or details"
            className="h-10 w-full rounded-lg border border-line-strong bg-surface pr-3 pl-9 text-[0.9375rem] focus:border-primary focus:outline-none"
          />
        </label>
        <fieldset className="flex flex-wrap gap-1.5">
          <legend className="sr-only">Show</legend>
          {FILTERS.map((f) => (
            <label
              key={f.id}
              className={`flex h-8 items-center rounded-full border px-3 text-[0.8125rem] font-semibold transition-colors duration-200 has-focus-visible:outline-3 has-focus-visible:outline-ring ${
                filter === f.id ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong hover:bg-soft'
              }`}
            >
              <input
                type="radio"
                name="ticket-filter"
                checked={filter === f.id}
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
        {categories.length > 0 && (
          <fieldset className="flex flex-wrap gap-1.5">
            <legend className="sr-only">Ticket type</legend>
            {[{ letter: '', name: 'All types' }, ...categories].map((c) => (
              <label
                key={c.letter || 'all'}
                className={`flex h-8 items-center rounded-full border px-3 text-[0.8125rem] font-semibold transition-colors duration-200 has-focus-visible:outline-3 has-focus-visible:outline-ring ${
                  letter === c.letter ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong hover:bg-soft'
                }`}
              >
                <input
                  type="radio"
                  name="ticket-category"
                  checked={letter === c.letter}
                  onChange={() => {
                    setLetter(c.letter)
                    setPage(0)
                  }}
                  className="sr-only"
                />
                {c.name}
              </label>
            ))}
          </fieldset>
        )}
      </div>

      {matches.length === 0 ? (
        <p className="py-8 text-center text-muted lg:flex-1">
          No tickets match.{' '}
          <button
            className="font-semibold text-primary underline"
            onClick={() => {
              setQuery('')
              setFilter('all')
            }}
          >
            Show all tickets
          </button>
        </p>
      ) : (
        <>
        {/* When the table is wider than the page (phones, or an event with extra columns), say the rest is a swipe away. */}
        <p className={`-mb-1 text-xs text-muted ${wide ? '' : 'sm:hidden'}`}>
          {wide ? 'Scroll sideways, or hold and drag the table, to see all the columns.' : 'Swipe the table sideways to see all the columns.'}
        </p>
        {/* Phones and tablets: the page scrolls, the table swipes sideways. Computers: the box keeps one height (whatever
            the window leaves) whatever Show is set to; more rows scroll inside it with a thin bar, headings stuck to its top.
            One wider than the page (extra columns) scrolls sideways too, and a mouse can hold and drag it (not from a box
            being typed in, where dragging selects text). */}
        <div
          ref={boxRef}
          className={`relative overflow-x-auto rounded-xl border border-line [scrollbar-color:var(--line-strong)_transparent] scrollbar-thin lg:min-h-60 lg:flex-1 lg:overflow-y-auto ${wide ? 'cursor-grab active:cursor-grabbing' : 'lg:overflow-x-clip'}`}
          onPointerDown={(e) => {
            if (!wide || e.pointerType !== 'mouse' || e.button !== 0) return
            if ((e.target as Element).closest('input, textarea, button, a, label, select')) return
            e.preventDefault() // no text selection while dragging
            drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (drag.current) e.currentTarget.scrollLeft = drag.current.left - (e.clientX - drag.current.x)
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          <table ref={tableRef} className="w-full text-left text-sm">
            <thead className="sticky top-0 z-10 bg-soft text-[0.8125rem] whitespace-nowrap text-muted shadow-[0_1px_0_var(--line)]">
              <tr>
                <th scope="col" className="w-20 px-3 py-2.5 font-semibold">Ticket</th>
                {COLS.map((c) => (
                  <th key={c.key} scope="col" className={`px-2 py-2.5 font-semibold ${c.width}`} style={c.key === 'name' ? { minWidth: nameWidth } : undefined}>
                    {c.label}
                  </th>
                ))}
                <th scope="col" className="min-w-24 px-3 py-2.5 font-semibold">Table</th>
                <th scope="col" className="w-28 px-3 py-2.5 font-semibold">Status</th>
                <th scope="col" className="w-24 px-3 py-2.5 font-semibold">Group</th>
                <th scope="col" className="w-36 px-3 py-2.5 font-semibold">Checked in</th>
                {!readOnly && (
                  <th scope="col" className="w-24 px-2 py-2.5">
                    <span className="sr-only">Remove</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {shown.map((t) => {
                const state = rowState[t.ticket]
                return (
                  <tr key={t.ticket} className="hover:bg-soft/50">
                    <th scope="row" className="whitespace-nowrap px-3 py-1.5 font-bold tabular-nums">
                      {t.ticket}
                    </th>
                    {COLS.map((c) => (
                      <td key={c.key} className="px-1 py-1">
                        <label htmlFor={`${c.key}-${t.ticket}`} className="sr-only">
                          {c.label} for ticket {t.ticket}
                        </label>
                        <input
                          id={`${c.key}-${t.ticket}`}
                          value={draft[t.ticket][c.key]}
                          readOnly={readOnly}
                          autoComplete="off"
                          placeholder="—"
                          title={draft[t.ticket][c.key] || undefined}
                          onChange={(e) => {
                            edit(t.ticket, c.key, e.target.value)
                            if (c.key === 'notes') growNote(t.ticket, e.currentTarget)
                          }}
                          // Not when focus comes back from the note box as it closes, or it would pop right open again.
                          onFocus={(e) =>
                            c.key === 'notes' &&
                            !readOnly &&
                            !pressing.current &&
                            !(pop?.ticket === t.ticket && (e.relatedTarget as Element | null)?.closest('[popover]')) &&
                            growNote(t.ticket, e.currentTarget)
                          }
                          onPointerDown={() => c.key === 'notes' && (pressing.current = true)}
                          onClick={(e) => {
                            if (c.key !== 'notes') return
                            pressing.current = false
                            if (!readOnly) growNote(t.ticket, e.currentTarget)
                          }}
                          onBlur={() => save(t.ticket)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              next(t.ticket, c.key)
                            } else if (e.key === 'Escape') edit(t.ticket, c.key, saved[t.ticket][c.key])
                          }}
                          className={readOnly ? 'h-9 w-full border-0 bg-transparent px-2 text-sm' : `h-9 w-full rounded-md border border-transparent bg-transparent px-2.5 text-sm transition-colors duration-150 placeholder:text-muted/60 hover:border-primary/60 focus:border-primary focus:bg-surface focus:ring-2 focus:ring-primary/25 focus:outline-none`}
                        />
                      </td>
                    ))}
                    <td className="px-1 py-1">
                      {/* Given tickets on an open event with tables pick theirs here; the rest just show it. */}
                      {!readOnly && seatable.length > 0 && isGiven(saved[t.ticket]) ? (
                        <>
                          <label htmlFor={`table-${t.ticket}`} className="sr-only">
                            Table for ticket {t.ticket}
                          </label>
                          <select
                            id={`table-${t.ticket}`}
                            value={seatable.some((x) => x.id === t.tableId) ? t.tableId : ''}
                            disabled={state === 'saving'}
                            onChange={(e) => seat(t.ticket, e.target.value)}
                            className="h-9 w-full min-w-28 cursor-pointer rounded-md border border-transparent bg-transparent px-1.5 text-sm transition-colors duration-150 hover:border-primary/60 focus:border-primary focus:bg-surface focus:ring-2 focus:ring-primary/25 focus:outline-none disabled:cursor-wait disabled:opacity-60"
                          >
                            <option value="">—</option>
                            {seatable.map((x) => (
                              <option key={x.id} value={x.id}>
                                {x.name} · {counts.get(x.id) ?? 0}/{x.seats}
                              </option>
                            ))}
                          </select>
                        </>
                      ) : (
                        <span className="block px-2 text-[0.8125rem] whitespace-nowrap">{tableName(tables, t.tableId)}</span>
                      )}
                    </td>
                    {/* Pills never break across lines; the table scrolls sideways instead. */}
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      {state === 'saving' ? (
                        <span className="text-[0.8125rem] text-muted">Saving…</span>
                      ) : state === 'error' ? (
                        <span role="alert" className="text-[0.8125rem] font-semibold text-bad-text" title={errors[t.ticket]}>
                          Not saved
                        </span>
                      ) : isGiven(t) ? (
                        <span className="rounded-full bg-ok/10 px-2.5 py-0.5 text-[0.8125rem] font-bold text-ok-text">Given</span>
                      ) : (
                        <span className="rounded-full bg-soft px-2.5 py-0.5 text-[0.8125rem] font-semibold text-muted">Not given</span>
                      )}
                    </td>
                    {/* Tickets under the same name (a family). Blank for one ticket. */}
                    <td className="px-3 py-1.5 text-[0.8125rem] whitespace-nowrap text-muted tabular-nums">
                      {isGiven(t) && (groups.get(groupKey(t.name))?.total ?? 0) > 1 && `${groups.get(groupKey(t.name))!.total} tickets`}
                    </td>
                    <td className="px-3 py-1.5 text-[0.8125rem] whitespace-nowrap text-muted">
                      {t.checkedInAt ? `${fmt(t.checkedInAt)} by ${t.checkedInBy || 'someone'}` : 'Not yet'}
                    </td>
                    {!readOnly && (
                      <td className="px-2 py-1.5 text-right">
                        {isGiven(saved[t.ticket]) && (
                          <button
                            onClick={() => remove({ ticket: t.ticket, name: saved[t.ticket].name })}
                            disabled={!!t.checkedInAt || state === 'saving'}
                            title={t.checkedInAt ? 'Already checked in. Undo the check-in on the Desk first.' : undefined}
                            aria-label={`Remove ${saved[t.ticket].name} from ticket ${t.ticket}`}
                            className="h-8 rounded-md border border-bad/40 px-2.5 text-[0.8125rem] font-semibold text-bad-text transition-colors duration-150 hover:bg-bad/10 disabled:cursor-not-allowed disabled:border-line disabled:text-muted disabled:opacity-60"
                          >
                            Remove
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        </>
      )}

      {pop && (
        // ponytail: fixed at the button's spot when opened; it doesn't follow if the table scrolls (light-dismiss closes it on outside clicks).
        <div
          key={pop.ticket}
          ref={popRef}
          popover="auto"
          onToggle={(e) => e.newState === 'closed' && setPop((p) => (p?.ticket === pop.ticket ? null : p))}
          style={{ top: pop.top, left: pop.left }}
          className="fixed inset-auto m-0 w-72 rounded-xl border border-line bg-surface p-3 text-ink shadow-2xl"
        >
          <label htmlFor="note-pop" className="mb-1.5 block text-[0.8125rem] font-semibold text-muted">
            Note for ticket {pop.ticket}
          </label>
          <textarea
            id="note-pop"
            rows={4}
            // Keep typing where you left off in the cell.
            onFocus={(e) => {
              delete e.currentTarget.dataset.cancel // an Escape from last time must not block this edit's save
              e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)
            }}
            value={draft[pop.ticket].notes}
            onChange={(e) => edit(pop.ticket, 'notes', e.target.value)}
            // Clicking Save, clicking outside or pressing Enter all blur the box, which saves it.
            onBlur={(e) => !e.currentTarget.dataset.cancel && save(pop.ticket)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                e.currentTarget.blur()
                popRef.current?.hidePopover()
              } else if (e.key === 'Escape') {
                // Escape throws the typing away; mark it so the blur doesn't save it.
                e.currentTarget.dataset.cancel = '1'
                edit(pop.ticket, 'notes', saved[pop.ticket].notes)
              }
            }}
            className="w-full resize-none rounded-md border border-line-strong bg-paper px-2.5 py-2 text-sm focus:border-primary focus:ring-2 focus:ring-primary/25 focus:outline-none"
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-xs text-muted">Enter saves, Esc cancels</span>
            <button
              type="button"
              onClick={() => popRef.current?.hidePopover()}
              className="h-8 rounded-md bg-accent px-3 text-[0.8125rem] font-bold text-accent-ink transition-colors duration-200 hover:bg-accent-hover"
            >
              Save
            </button>
          </div>
        </div>
      )}

      <p role="status" className={`text-sm ${Object.values(rowState).includes('error') ? 'font-semibold text-bad-text' : 'text-muted'}`}>
        {Object.values(rowState).includes('error')
          ? 'Some changes weren’t saved. Click the field and press Enter to try again.'
          : 'Changes save automatically.'}
      </p>
      <Pager
        page={current}
        size={size}
        total={matches.length}
        // A new page starts at its first row, not where the last one was scrolled to.
        onPage={(p) => {
          setPage(p)
          boxRef.current?.scrollTo({ top: 0 })
        }}
        onSize={(s) => {
          setSize(s)
          setPage(0)
          boxRef.current?.scrollTo({ top: 0 })
        }}
      />
    </section>
  )
}
