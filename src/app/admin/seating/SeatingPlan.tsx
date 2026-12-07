'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { saveTablesAction, seatGuestAction } from '../../actions'
import { confirmDialog } from '../../confirm'
import Select from '../../Select'
import { toast } from '../../toast'
import FloorMap from '../../seating/FloorMap'
import GuestSearch from '../../seating/GuestSearch'
import { useHighlight } from '../../seating/SeatingView'
import TableDialog from '../../seating/TableDialog'
import TableGuests from '../../seating/TableGuests'
import { dropTicketDash } from '@/lib/categories'
import { isGiven, matchTicket } from '@/lib/display'
import { nextAngle, nextTableId, nextTableName, seatedCounts, tableName, tablesProblem } from '@/lib/seating'
import type { SeatTable, Ticket } from '@/lib/types'

const clamp = (n: number) => Math.min(1, Math.max(0, n))
const LIST_MAX = 50

const button =
  'flex h-10 shrink-0 items-center rounded-lg border border-line-strong bg-surface px-3.5 text-[15px] font-semibold whitespace-nowrap transition-colors duration-200 hover:bg-soft'
const input = 'h-10 w-full rounded-lg border-[1.5px] border-line-strong bg-surface px-3 text-[15px] font-medium focus:border-primary focus:outline-none'
const label = (t: SeatTable) => (t.shape === 'stage' ? 'Stage' : `Table ${t.name}`)
const heading = 'text-xs font-bold tracking-wider text-muted uppercase'
const quiet = 'h-10 w-fit rounded-lg px-2 -mx-2 text-sm font-semibold text-bad-text hover:bg-soft'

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
  const [open, setOpen] = useState<string | null>(null)
  const { highlight, pick, closed, mapRef } = useHighlight()

  const guests = tickets.filter(isGiven)
  // Only tables that exist count: a guest whose table is gone is not seated.
  const counts = seatedCounts(guests.map((g) => ({ tableId: seat[g.ticket] ?? '' })), tables)
  const seatedTotal = [...counts.values()].reduce((a, b) => a + b, 0)
  const notSeated = guests.filter((g) => !counts.has(seat[g.ticket] ?? ''))
  const current = tables.find((t) => t.id === open) ?? null
  const chosen = tables.find((t) => t.id === selected) ?? null
  const openTable = (id: string) => {
    setSelected(id)
    setOpen(id)
  }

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

        <GuestSearch
          guests={guests.map((g) => ({ ticket: g.ticket, name: g.name, tableId: seat[g.ticket] ?? '' }))}
          tables={tables}
          onPick={(_, t) => {
            if (!t) return
            pick(t.id)
            openTable(t.id)
          }}
        />
        <div ref={mapRef}>
        <FloorMap
          tables={tables}
          counts={counts}
          selected={selected}
          highlight={highlight}
          onOpen={openTable}
          onSelect={setSelected}
          editable={{ onMove: move, onMoveEnd: (id, x0, y0, x, y) => saveTables(at(id, x, y), at(id, x0, y0)) }}
        />
        </div>
        <p className="text-xs text-muted">
          {tables.length ? 'Click a table to see its guests and change it. Drag a table to move it, or select it and use the arrow keys.' : 'Add a table to start the plan.'}
        </p>
      </section>

      {/* Below the 65px admin header on a laptop; scrolls on its own if it's taller than the screen. */}
      <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-[81px] lg:max-h-[calc(100dvh-97px)] lg:overflow-y-auto">
        {chosen ? (
          <TablePanel
            key={chosen.id}
            table={chosen}
            guests={guests}
            notSeated={notSeated}
            seat={seat}
            tables={tables}
            count={counts.get(chosen.id) ?? 0}
            onChange={(patch) => change(chosen.id, patch)}
            onDelete={() => remove(chosen)}
            onSeat={seatAt}
          />
        ) : (
          <section aria-label="Selected table" className="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-4">
            <p className="text-[15px] font-semibold">Click a table to see who sits there.</p>
            <p className="text-sm text-muted">
              {seatedTotal} of {guests.length} seated
            </p>
          </section>
        )}
        <NotSeated guests={notSeated} tables={tables} onSeat={seatAt} />
      </div>

      <TableDialog
        table={current}
        onClose={() => {
          setOpen(null)
          closed()
        }}
      >
        {current && <TableGuests table={current} guests={guests.filter((g) => seat[g.ticket] === current.id)} />}
      </TableDialog>
    </div>
  )
}

type PanelProps = {
  table: SeatTable
  guests: Ticket[]
  notSeated: Ticket[]
  seat: Record<string, string>
  tables: SeatTable[]
  count: number
  onChange: (patch: Partial<SeatTable>) => Promise<boolean>
  onDelete: () => void
  onSeat: (ticket: string, tableId: string) => void
}

/** The side panel for the selected table: its guests, its settings, and deleting it. */
function TablePanel({ table, guests, notSeated, seat, tables, count, onChange, onDelete, onSeat }: PanelProps) {
  const [query, setQuery] = useState('')
  const here = guests.filter((g) => seat[g.ticket] === table.id)
  const found = query.trim() ? guests.filter((g) => seat[g.ticket] !== table.id && matchTicket(g, query, 'all')).slice(0, 8) : notSeated.slice(0, 8)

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
      <section aria-labelledby="panel-title" className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4">
        <h2 id="panel-title" className="text-lg font-extrabold">
          Stage
        </h2>
        <p className="text-[15px] text-muted">It shows where the front of the room is. It has no seats.</p>
        <div className="mt-2 border-t border-line pt-2">
          <button type="button" onClick={onDelete} className={quiet}>
            Delete stage
          </button>
        </div>
      </section>
    )

  return (
    <section aria-labelledby="panel-title" className="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="panel-title" className="min-w-0 truncate text-lg font-extrabold">
          Table {table.name}
        </h2>
        <span className={`shrink-0 text-sm font-bold tabular-nums ${count > table.seats ? 'text-bad-text' : 'text-muted'}`}>
          {count}/{table.seats}
        </span>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className={heading}>Guests</h3>
        {here.length ? (
          <ul className="flex flex-col divide-y divide-line">
            {here.map((g) => (
              <li key={g.ticket} className="flex items-center gap-2 py-1">
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">
                  {g.name} <span className="text-sm font-medium text-muted">{g.ticket}</span>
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
        <label className="mt-1 flex flex-col gap-1 text-sm font-semibold">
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
      </div>

      <div className="flex flex-col gap-3">
        <h3 className={heading}>Table settings</h3>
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
          <div role="group" aria-label="Shape" className="flex h-10 rounded-lg border border-line-strong p-0.5">
            {(['round', 'long'] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={table.shape === s}
                // A round table has no angle.
                onClick={() => table.shape !== s && onChange(s === 'round' ? { shape: s, angle: undefined } : { shape: s })}
                className={`rounded-md px-3 text-sm font-semibold ${table.shape === s ? 'bg-primary text-primary-ink' : 'text-muted hover:bg-soft'}`}
              >
                {s === 'round' ? 'Round' : 'Long'}
              </button>
            ))}
          </div>
          {table.shape === 'long' && (
            <button type="button" onClick={() => onChange({ angle: nextAngle(table.angle) })} className={button}>
              Rotate <span className="ml-1.5 text-sm font-medium text-muted tabular-nums">{table.angle ?? 0}°</span>
            </button>
          )}
        </div>
      </div>

      <div className="border-t border-line pt-2">
        <button type="button" onClick={onDelete} className={quiet}>
          Delete table
        </button>
      </div>
    </section>
  )
}

function NotSeated({ guests, tables, onSeat }: { guests: Ticket[]; tables: SeatTable[]; onSeat: (ticket: string, tableId: string) => void }) {
  const [query, setQuery] = useState('')
  const matches = guests.filter((g) => matchTicket(g, query, 'all'))
  const seats = tables.filter((t) => t.shape !== 'stage')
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
              {seats.length > 0 && (
                <Select label={`Seat ${g.name} (${g.ticket}) at a table`} compact value="" onChange={(e) => e.target.value && onSeat(g.ticket, e.target.value)} className="w-32 shrink-0">
                  <option value="">Seat at…</option>
                  {seats.map((t) => (
                    <option key={t.id} value={t.id}>
                      Table {t.name}
                    </option>
                  ))}
                </Select>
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
