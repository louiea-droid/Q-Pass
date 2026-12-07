'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { saveTablesAction, seatGuestAction } from '../../actions'
import { confirmDialog } from '../../confirm'
import { toast } from '../../toast'
import { dropTicketDash } from '@/lib/categories'
import { isGiven, matchTicket } from '@/lib/display'
import { nextTableId, nextTableName, seatedCounts, tableName, tablesProblem } from '@/lib/seating'
import type { SeatTable, Ticket } from '@/lib/types'

const clamp = (n: number) => Math.min(1, Math.max(0, n))
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const LIST_MAX = 50

const button =
  'flex h-10 shrink-0 items-center rounded-lg border border-line-strong bg-surface px-3.5 text-[15px] font-semibold whitespace-nowrap transition-colors duration-200 hover:bg-soft'
const input = 'h-10 w-full rounded-lg border-[1.5px] border-line-strong bg-surface px-3 text-[15px] font-medium focus:border-primary focus:outline-none'
const label = (t: SeatTable) => (t.shape === 'stage' ? 'Stage' : `Table ${t.name}`)

export default function SeatingPlan({ event, tables: initial, tickets }: { event: string; tables: SeatTable[]; tickets: Ticket[] }) {
  const router = useRouter()
  const [tables, setTablesState] = useState(initial)
  // Always the newest list, even inside a handler from an older render: a drag or arrow move saves this,
  // so it can't undo a rename that saved (on blur) after the drag began.
  const latest = useRef(initial)
  const setTables = (next: SeatTable[]) => {
    latest.current = next
    setTablesState(next)
  }
  const [seat, setSeat] = useState<Record<string, string>>(() => Object.fromEntries(tickets.map((t) => [t.ticket, t.tableId])))
  const [selected, setSelected] = useState<string | null>(null)
  const plan = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: string; x0: number; y0: number; px: number; py: number; x: number; y: number; moved: boolean } | null>(null)
  const keyStart = useRef<{ id: string; x0: number; y0: number } | null>(null)

  const guests = tickets.filter(isGiven)
  // Only tables that exist count: a guest whose table is gone is not seated.
  const counts = seatedCounts(guests.map((g) => ({ tableId: seat[g.ticket] ?? '' })), tables)
  const seatedTotal = [...counts.values()].reduce((a, b) => a + b, 0)
  const notSeated = guests.filter((g) => !counts.has(seat[g.ticket] ?? ''))
  const current = tables.find((t) => t.id === selected)

  /** Shows `next` at once; puts `prev` back if the save is refused. */
  async function saveTables(next: SeatTable[], prev: SeatTable[]): Promise<boolean> {
    setTables(next)
    const problem = tablesProblem(next)
    const r = problem ? { error: problem } : await saveTablesAction(event, next)
    if (!r.error) return true
    setTables(prev)
    toast(r.error)
    return false
  }

  const change = (id: string, patch: Partial<SeatTable>) => saveTables(latest.current.map((t) => (t.id === id ? { ...t, ...patch } : t)), latest.current)
  /** The newest list with one table at (x, y). */
  const at = (id: string, x: number, y: number) => latest.current.map((t) => (t.id === id ? { ...t, x: clamp(x), y: clamp(y) } : t))
  const move = (id: string, x: number, y: number) => setTables(at(id, x, y))

  function add(shape: SeatTable['shape']) {
    const t: SeatTable = {
      id: nextTableId(latest.current),
      name: shape === 'stage' ? 'Stage' : nextTableName(latest.current),
      shape,
      seats: shape === 'round' ? 10 : shape === 'long' ? 8 : 0,
      x: 0.5,
      y: 0.5,
    }
    setSelected(t.id)
    saveTables([...latest.current, t], latest.current)
  }

  async function remove(t: SeatTable) {
    const n = counts.get(t.id) ?? 0
    const ok = await confirmDialog({
      title: `Delete ${label(t)}?`,
      message: n ? `Its ${n === 1 ? 'guest goes' : `${n} guests go`} back to Not seated yet.` : 'Nobody is seated there yet.',
      action: 'Delete',
    })
    if (!ok) return
    const prevSeat = seat
    setSelected(null)
    // The database unseats them in the same call; do it here too, so a new table can't pick them up.
    setSeat((s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v === t.id ? '' : v])))
    if (await saveTables(latest.current.filter((x) => x.id !== t.id), latest.current)) router.refresh()
    else setSeat(prevSeat)
  }

  async function seatAt(ticket: string, tableId: string) {
    const prev = seat[ticket] ?? ''
    setSeat((s) => ({ ...s, [ticket]: tableId }))
    const r = await seatGuestAction(event, ticket, tableId)
    if (r.error) {
      setSeat((s) => ({ ...s, [ticket]: prev }))
      toast(r.error)
    } else router.refresh()
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section aria-label="Floor plan" className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-surface p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={button} onClick={() => add('round')}>
            + Round table
          </button>
          <button type="button" className={button} onClick={() => add('long')}>
            + Long table
          </button>
          {!tables.some((t) => t.shape === 'stage') && (
            <button type="button" className={button} onClick={() => add('stage')}>
              + Stage
            </button>
          )}
          <p className="ml-auto text-sm font-semibold text-muted">
            {seatedTotal} of {guests.length} seated
          </p>
        </div>

        <div
          ref={plan}
          className="relative aspect-16/10 w-full overflow-hidden rounded-xl border border-line bg-soft"
          onClick={(e) => e.target === e.currentTarget && setSelected(null)}
        >
          {tables.length === 0 && (
            <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-muted">Add a table to start the plan.</p>
          )}
          {tables.map((t) => {
            const n = counts.get(t.id) ?? 0
            const on = t.id === selected
            const shape =
              t.shape === 'stage'
                ? 'h-10 w-32 rounded-lg bg-ink text-paper sm:h-12 sm:w-44'
                : `${t.shape === 'round' ? 'size-12 rounded-full sm:size-16' : 'h-11 w-20 rounded-lg sm:h-12 sm:w-28'} border-2 ${
                    on ? 'border-primary bg-accent text-accent-ink' : 'border-line-strong bg-surface'
                  }`
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                aria-label={t.shape === 'stage' ? 'Stage' : `Table ${t.name}, ${n} of ${t.seats} seats`}
                style={{ left: `${t.x * 100}%`, top: `${t.y * 100}%` }}
                className={`absolute flex -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none flex-col items-center justify-center leading-tight select-none active:cursor-grabbing ${shape} ${
                  on ? 'z-10 ring-2 ring-ring ring-offset-2 ring-offset-soft' : ''
                }`}
                // Selected on focus or click, not on pointer down: a name being edited saves (on blur) before the panel switches.
                onFocus={() => setSelected(t.id)}
                onClick={() => setSelected(t.id)}
                onPointerDown={(e) => {
                  if (e.button !== 0) return
                  e.currentTarget.setPointerCapture(e.pointerId)
                  drag.current = { id: t.id, x0: t.x, y0: t.y, px: e.clientX, py: e.clientY, x: t.x, y: t.y, moved: false }
                }}
                onPointerMove={(e) => {
                  const d = drag.current
                  if (!d || d.id !== t.id || !plan.current) return
                  const dx = e.clientX - d.px
                  const dy = e.clientY - d.py
                  if (!d.moved && Math.hypot(dx, dy) < 4) return // a click, not a drag
                  d.moved = true
                  const box = plan.current.getBoundingClientRect()
                  d.x = clamp(d.x0 + dx / box.width)
                  d.y = clamp(d.y0 + dy / box.height)
                  move(t.id, d.x, d.y)
                }}
                onPointerUp={() => {
                  const d = drag.current
                  drag.current = null
                  if (d?.moved) saveTables(at(d.id, d.x, d.y), at(d.id, d.x0, d.y0))
                }}
                onPointerCancel={() => {
                  const d = drag.current
                  if (d) setTables(at(d.id, d.x0, d.y0))
                  drag.current = null
                }}
                // Arrows move 1% per press (held: it repeats); it saves once the key is let go.
                onKeyDown={(e) => {
                  const a = ARROWS[e.key]
                  if (!a) return
                  e.preventDefault()
                  keyStart.current ??= { id: t.id, x0: t.x, y0: t.y }
                  move(t.id, t.x + a[0] / 100, t.y + a[1] / 100)
                }}
                onKeyUp={(e) => {
                  const k = keyStart.current
                  if (!ARROWS[e.key] || !k) return
                  keyStart.current = null
                  saveTables(latest.current, at(k.id, k.x0, k.y0))
                }}
              >
                <span className="max-w-full truncate px-1 text-sm font-bold">{t.shape === 'stage' ? 'Stage' : t.name}</span>
                {t.shape !== 'stage' && <span className={`text-xs ${n > t.seats ? 'font-extrabold text-bad-text' : 'opacity-75'}`}>{n}/{t.seats}</span>}
              </button>
            )
          })}
        </div>
        <p className="text-xs text-muted">Drag a table to move it, or select it and use the arrow keys.</p>
      </section>

      <div className="flex min-w-0 flex-col gap-4">
        {current ? (
          <TablePanel
            key={current.id}
            table={current}
            guests={guests}
            seat={seat}
            tables={tables}
            count={counts.get(current.id) ?? 0}
            onChange={(patch) => change(current.id, patch)}
            onDelete={() => remove(current)}
            onSeat={seatAt}
          />
        ) : (
          <p className="rounded-2xl border border-line bg-surface p-4 text-[15px] text-muted">Click a table to see who sits there and seat guests.</p>
        )}
        <NotSeated guests={notSeated} target={current && current.shape !== 'stage' ? current : undefined} onSeat={seatAt} />
      </div>
    </div>
  )
}

type PanelProps = {
  table: SeatTable
  guests: Ticket[]
  seat: Record<string, string>
  tables: SeatTable[]
  count: number
  onChange: (patch: Partial<SeatTable>) => Promise<boolean>
  onDelete: () => void
  onSeat: (ticket: string, tableId: string) => void
}

function TablePanel({ table, guests, seat, tables, count, onChange, onDelete, onSeat }: PanelProps) {
  const [query, setQuery] = useState('')
  const here = guests.filter((g) => seat[g.ticket] === table.id)
  const found = query.trim() ? guests.filter((g) => seat[g.ticket] !== table.id && matchTicket(g, query, 'all')).slice(0, 8) : []

  /** Saves a field when it loses focus; puts the old value back if the save is refused. */
  const commit = (field: 'name' | 'seats', old: string) => async (e: React.FocusEvent<HTMLInputElement>) => {
    const el = e.currentTarget
    const v = el.value.trim()
    if (v === old) return
    if (!(await onChange(field === 'name' ? { name: v } : { seats: Math.round(Number(v)) }))) el.value = old
  }
  const keys = (old: string) => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') e.currentTarget.blur()
    if (e.key === 'Escape') {
      e.currentTarget.value = old
      e.currentTarget.blur()
    }
  }

  if (table.shape === 'stage')
    return (
      <section aria-label="Stage" className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
        <h2 className="text-lg font-extrabold">Stage</h2>
        <p className="text-[15px] text-muted">The stage shows where the front of the room is. It has no seats.</p>
        <button type="button" onClick={onDelete} className={`${button} w-fit text-bad-text`}>
          Delete stage
        </button>
      </section>
    )

  return (
    <section aria-labelledby="table-title" className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="table-title" className="truncate text-lg font-extrabold">
          Table {table.name}
        </h2>
        <span className={`text-sm font-semibold ${count > table.seats ? 'text-bad-text' : 'text-muted'}`}>
          {count}/{table.seats} seated
        </span>
      </div>
      <div className="flex gap-2.5">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-semibold">
          Name
          <input key={table.name} defaultValue={table.name} maxLength={30} autoComplete="off" onBlur={commit('name', table.name)} onKeyDown={keys(table.name)} className={input} />
        </label>
        <label className="flex w-24 flex-col gap-1 text-sm font-semibold">
          Seats
          <input
            key={table.seats}
            type="number"
            inputMode="numeric"
            min={1}
            max={50}
            defaultValue={table.seats}
            onBlur={commit('seats', String(table.seats))}
            onKeyDown={keys(String(table.seats))}
            className={input}
          />
        </label>
      </div>
      <div className="flex items-center gap-2">
        <div role="group" aria-label="Shape" className="flex rounded-lg border border-line-strong p-0.5">
          {(['round', 'long'] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={table.shape === s}
              onClick={() => table.shape !== s && onChange({ shape: s })}
              className={`h-9 rounded-md px-3 text-sm font-semibold ${table.shape === s ? 'bg-primary text-primary-ink' : 'text-muted hover:bg-soft'}`}
            >
              {s === 'round' ? 'Round' : 'Long'}
            </button>
          ))}
        </div>
        <button type="button" onClick={onDelete} className={`${button} ml-auto text-bad-text`}>
          Delete
        </button>
      </div>

      <h3 className="pt-1 text-sm font-bold">Seated here</h3>
      {here.length ? (
        <ul className="flex flex-col divide-y divide-line">
          {here.map((g) => (
            <li key={g.ticket} className="flex items-center gap-2 py-1">
              <span className="min-w-0 flex-1 truncate text-[15px]">
                {g.name} <span className="text-sm text-muted">{g.ticket}</span>
              </span>
              <button
                type="button"
                aria-label={`Take ${g.name} (${g.ticket}) off this table`}
                onClick={() => onSeat(g.ticket, '')}
                className="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-bad-text"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Nobody yet.</p>
      )}

      <label className="flex flex-col gap-1 text-sm font-semibold">
        Add guest
        <input type="search" value={query} onChange={(e) => setQuery(dropTicketDash(e.target.value))} placeholder="Name or ticket number" autoComplete="off" className={input} />
      </label>
      {query.trim() && !found.length && <p className="text-sm text-muted">No guest with a name matches.</p>}
      {found.length > 0 && (
        <ul className="flex flex-col gap-1">
          {found.map((g) => {
            const at = tableName(tables, seat[g.ticket] ?? '')
            return (
              <li key={g.ticket}>
                <button
                  type="button"
                  onClick={() => {
                    onSeat(g.ticket, table.id)
                    setQuery('')
                  }}
                  className="flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-left hover:bg-soft"
                >
                  <span className="min-w-0 flex-1 truncate text-[15px]">
                    {g.name} <span className="text-sm text-muted">{g.ticket}</span>
                  </span>
                  {at && <span className="shrink-0 text-xs text-muted">at {at}, moves here</span>}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function NotSeated({ guests, target, onSeat }: { guests: Ticket[]; target?: SeatTable; onSeat: (ticket: string, tableId: string) => void }) {
  const [query, setQuery] = useState('')
  const matches = guests.filter((g) => matchTicket(g, query, 'all'))
  return (
    <section aria-labelledby="not-seated" className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
      <h2 id="not-seated" className="text-lg font-extrabold">
        Not seated yet <span className="text-sm font-semibold text-muted">{guests.length}</span>
      </h2>
      {guests.length > 0 && (
        <input
          type="search"
          aria-label="Search guests who aren’t seated"
          value={query}
          onChange={(e) => setQuery(dropTicketDash(e.target.value))}
          placeholder="Name or ticket number"
          autoComplete="off"
          className={input}
        />
      )}
      {guests.length === 0 ? (
        <p className="text-sm text-muted">Everyone with a name has a table.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {matches.slice(0, LIST_MAX).map((g) => (
            <li key={g.ticket} className="flex min-h-10 items-center gap-2 py-1">
              <span className="min-w-0 flex-1 truncate text-[15px]">
                {g.name} <span className="text-sm text-muted">{g.ticket}</span>
              </span>
              {target && (
                <button type="button" onClick={() => onSeat(g.ticket, target.id)} className={`${button} h-10 px-3 text-sm`}>
                  Seat here
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {matches.length > LIST_MAX && <p className="text-sm text-muted">{matches.length - LIST_MAX} more. Search to find them.</p>}
      {guests.length > 0 && !matches.length && <p className="text-sm text-muted">No one matches.</p>}
    </section>
  )
}
