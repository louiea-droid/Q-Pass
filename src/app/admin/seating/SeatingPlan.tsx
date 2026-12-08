'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { saveRoomAction, saveTablesAction, seatGuestAction } from '../../actions'
import { confirmDialog } from '../../confirm'
import { toast } from '../../toast'
import FloorMap, { GUEST_DRAG } from '../../seating/FloorMap'
import GuestSearch from '../../seating/GuestSearch'
import { useHighlight } from '../../seating/SeatingView'
import { dropTicketDash } from '@/lib/categories'
import { isGiven, matchTicket } from '@/lib/display'
import { families, groupCounts, groupKey } from '@/lib/groups'
import { nextAngle, nextShrink, nextTableId, nextTableName, ROOM_MAX, roomOf, seatedCounts, tableName, tablesProblem } from '@/lib/seating'
import type { Room, SeatTable, Ticket } from '@/lib/types'

const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n))
const LIST_MAX = 50

const button =
  'flex h-10 shrink-0 items-center rounded-lg border border-line-strong bg-surface px-3.5 text-[15px] font-semibold whitespace-nowrap transition-colors duration-200 hover:bg-soft'
const input = 'h-10 w-full rounded-lg border-[1.5px] border-line-strong bg-surface px-3 text-[15px] font-medium focus:border-primary focus:outline-none'
const label = (t: SeatTable) => (t.shape === 'stage' ? 'Stage' : `Table ${t.name}`)
const heading = 'text-xs font-bold tracking-wider text-muted uppercase'
const small =
  'h-8 cursor-pointer rounded-lg border border-line-strong px-2.5 text-[13px] font-semibold whitespace-nowrap transition-colors duration-200 hover:bg-soft disabled:cursor-not-allowed disabled:opacity-50'
const quiet = 'h-10 w-fit rounded-lg px-2 -mx-2 text-sm font-semibold text-bad-text hover:bg-soft'

export default function SeatingPlan({
  event,
  tables: initial,
  room: initialRoom,
  tickets,
  picker,
}: {
  event: string
  tables: SeatTable[]
  room?: Room
  tickets: Ticket[]
  picker: React.ReactNode
}) {
  const [room, setRoomState] = useState(() => roomOf(initialRoom))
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
  const { highlight, pick, closed, mapRef } = useHighlight()

  const guests = tickets.filter(isGiven)
  // Only tables that exist count: a guest whose table is gone is not seated.
  const counts = seatedCounts(guests.map((g) => ({ tableId: seat[g.ticket] ?? '' })), tables)
  const seatedTotal = [...counts.values()].reduce((a, b) => a + b, 0)
  const notSeated = guests.filter((g) => !counts.has(seat[g.ticket] ?? ''))
  const chosen = tables.find((t) => t.id === selected) ?? null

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
  const at = (id: string, x: number, y: number) => latest.current.map((t) => (t.id === id ? { ...t, x: clamp(x, room.w), y: clamp(y, room.h) } : t))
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

  /** Shows the new room size at once; puts the old one back if the save is refused. */
  async function resize(next: Room) {
    const prev = room
    setRoomState(next)
    const r = await saveRoomAction(event, next)
    if (r.error) {
      setRoomState(prev)
      toast(r.error)
    } else router.refresh()
  }
  const shrink = nextShrink(room, tables)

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

  /** Seats one ticket, or a family's tickets, in one save. */
  async function seatAt(list: string[], tableId: string) {
    const prev = Object.fromEntries(list.map((t) => [t, seat[t] ?? '']))
    setSeat((s) => ({ ...s, ...Object.fromEntries(list.map((t) => [t, tableId])) }))
    const r = await seatGuestAction(event, list, tableId)
    if (r.error) {
      setSeat((s) => ({ ...s, ...prev }))
      toast(r.error)
    } else router.refresh()
  }

  const toGo = guests.length - seatedTotal
  const pct = guests.length ? Math.round((seatedTotal / guests.length) * 100) : 0
  const tool = 'flex h-10 shrink-0 cursor-pointer items-center rounded-lg border border-line-strong bg-surface px-3 text-sm font-semibold whitespace-nowrap transition-colors duration-200 hover:bg-soft'
  // Side columns stick 1.5rem from the top on a laptop and scroll on their own if taller than the screen.
  const side = 'flex min-w-0 flex-col gap-4 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto'

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
          <h1 className="text-2xl font-extrabold">Floor plan</h1>
          <p className="text-sm text-muted">{event}. Drag tables to where they are in the room, then click one to seat guests.</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="w-56">
            <p className="flex justify-between gap-2 text-sm font-bold tabular-nums">
              <span>
                {seatedTotal} of {guests.length} seated
              </span>
              {toGo > 0 && <span className="text-note-ink">{toGo} to go</span>}
            </p>
            <div role="progressbar" aria-label="Seated" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="mt-1.5 h-2 overflow-hidden rounded-full bg-soft">
              <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${pct}%` }} />
            </div>
          </div>
          {picker}
        </div>
      </div>

    {/* Computers: Not seated | map | the open table. Phones: map, the open table, then Not seated. */}
    <div className="grid items-start gap-4 lg:grid-cols-[15rem_minmax(0,1fr)_18rem]">
      <div className={`order-3 lg:order-0 ${side}`}>
        <NotSeated guests={notSeated} sizes={groupCounts(guests)} chosen={chosen} onSeat={seatAt} />
      </div>

      <section aria-label="Floor plan" className="order-1 flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-surface p-3 sm:p-4 lg:order-0">
        {/* Search and adding tables share one row above the map, so nothing covers the room. */}
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1">
            <GuestSearch
              guests={guests.map((g) => ({ ticket: g.ticket, name: g.name, tableId: seat[g.ticket] ?? '' }))}
              tables={tables}
              onPick={(_, t) => {
                if (!t) return
                // No pop-up here: select it for the side panel, then light it up and bring it into view.
                setSelected(t.id)
                pick(t.id)
                closed()
              }}
            />
          </div>
          <div role="group" aria-label="Add a table" className="flex gap-1.5">
            <button type="button" className={tool} onClick={() => add('round')}>
              + Round
            </button>
            <button type="button" className={tool} onClick={() => add('long')}>
              + Long
            </button>
            {!tables.some((t) => t.shape === 'stage') && (
              <button type="button" className={tool} onClick={() => add('stage')}>
                + Stage
              </button>
            )}
          </div>
        </div>
        <div ref={mapRef}>
          <FloorMap
            tables={tables}
            counts={counts}
            selected={selected}
            highlight={highlight}
            onOpen={setSelected}
            onSelect={setSelected}
            editable={{ onMove: move, onMoveEnd: (id, x0, y0, x, y) => saveTables(at(id, x, y), at(id, x0, y0)) }}
            onDropGuest={(list, id) => seatAt(list.split(','), id)}
            room={room}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="min-w-0 flex-[1_1_16rem] text-xs text-muted">
            {tables.length
              ? 'Drag a table, or select it and use the arrow keys, to move it. Click it to seat guests or change it. Drop a name on it to seat that guest.'
              : 'Add a table to start the plan.'}
          </p>
          {/* Out of space? Each step adds half a room; the map then scrolls and tables keep their size. */}
          <div role="group" aria-label="Room size" className="flex flex-wrap gap-1.5">
            <button type="button" className={small} disabled={room.w >= ROOM_MAX} onClick={() => resize({ ...room, w: room.w + 0.5 })}>
              Extend right
            </button>
            <button type="button" className={small} disabled={room.h >= ROOM_MAX} onClick={() => resize({ ...room, h: room.h + 0.5 })}>
              Extend down
            </button>
            {shrink && (
              <button
                type="button"
                className={small}
                disabled={!shrink.ok}
                title={shrink.ok ? undefined : 'Move the tables out of the edge first'}
                aria-description={shrink.ok ? undefined : 'Move the tables out of the edge first'}
                onClick={() => resize(shrink.room)}
              >
                Shrink
              </button>
            )}
          </div>
        </div>
      </section>

      <div className={`order-2 lg:order-0 ${side}`}>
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
          <section aria-label="Selected table" className="flex flex-col gap-1 rounded-2xl border border-dashed border-line-strong p-4 text-center">
            <p className="text-[15px] font-semibold">Click a table on the map to see who sits there.</p>
          </section>
        )}
      </div>
    </div>
    </>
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
  onSeat: (tickets: string[], tableId: string) => void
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
    <section aria-labelledby="panel-title" className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="panel-title" className="min-w-0 truncate text-lg font-extrabold">
          Table {table.name}
        </h2>
        <span className={`shrink-0 text-sm font-bold tabular-nums ${count > table.seats ? 'rounded bg-note px-1.5 text-note-ink' : 'text-muted'}`}>
          {count} of {table.seats}
        </span>
      </div>
      {/* One dot per seat: filled for a seated guest. */}
      <div aria-hidden="true" className="-mt-3 flex flex-wrap gap-1">
        {Array.from({ length: table.seats }, (_, i) => (
          <span key={i} className={`h-2 min-w-3 flex-1 rounded-full ${i < count ? 'bg-primary' : 'bg-soft'}`} />
        ))}
      </div>

      {/* Three parts, each with its own heading and a line between: who sits here, add someone, the table itself. */}
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className={heading}>Guests</h3>
          {table.seats > count && (
            <span className="text-xs text-muted">
              {table.seats - count} {table.seats - count === 1 ? 'seat' : 'seats'} free
            </span>
          )}
        </div>
        {here.length ? (
          <ul className="flex flex-col divide-y divide-line">
            {families(here).map((f) => (
              <li key={f.tickets[0].ticket} className="flex items-center gap-2 py-1.5">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold">{f.name}</span>
                  <span className="truncate text-xs text-muted tabular-nums">
                    {f.tickets.length > 1 && `${f.tickets.length} tickets · `}
                    {f.tickets.map((g) => g.ticket).join(', ')}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={`Take ${f.name} (${f.tickets.length > 1 ? `${f.tickets.length} tickets` : f.tickets[0].ticket}) off this table`}
                  onClick={() => onSeat(f.tickets.map((g) => g.ticket), '')}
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
      </div>

      <div className="flex flex-col gap-2 border-t border-line pt-4">
        <h3 id="add-guest" className={heading}>
          Add guest
        </h3>
        <input aria-labelledby="add-guest" type="search" value={query} onChange={(e) => setQuery(dropTicketDash(e.target.value))} placeholder="Name or ticket number" autoComplete="off" className={input} />
        {query.trim() && !found.length && <p className="text-sm text-muted">No guest with a name matches.</p>}
        {found.length > 0 && (
          <div className="flex flex-col gap-1">
            {!query.trim() && <p className="text-xs font-semibold text-muted">Not seated yet</p>}
            {/* Name on top; ticket and where they sit now under it; what a click does on the right. */}
            <ul className="flex flex-col divide-y divide-line">
              {found.map((g) => {
                const at = tableName(tables, seat[g.ticket] ?? '')
                return (
                  <li key={g.ticket}>
                    <button
                      type="button"
                      onClick={() => {
                        onSeat([g.ticket], table.id)
                        setQuery('')
                      }}
                      aria-label={`${at ? 'Move' : 'Add'} ${g.name} (${g.ticket}) ${at ? `from Table ${at} to` : 'to'} Table ${table.name}`}
                      className="group flex w-full cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1.5 text-left transition-colors duration-200 hover:bg-soft"
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-semibold">{g.name}</span>
                        <span className="truncate text-xs text-muted tabular-nums">
                          {g.ticket} · {at ? `At Table ${at}` : 'Not seated'}
                        </span>
                      </span>
                      <span
                        className={`shrink-0 rounded-md px-2 py-1 text-xs font-bold whitespace-nowrap ${
                          at ? 'bg-note text-note-ink' : 'bg-primary text-primary-ink'
                        }`}
                      >
                        {at ? 'Move here' : 'Add'}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 border-t border-line pt-4">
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

type NotSeatedProps = {
  guests: Ticket[]
  /** Tickets per name in the whole event, for "2 of 5 left". */
  sizes: Map<string, { total: number }>
  chosen: SeatTable | null
  onSeat: (tickets: string[], tableId: string) => void
}

/**
 * Guests with a name and no table, one row per name: a family's tickets seat together. Seat puts them at the table
 * open on the right; a row can also be dragged onto the map.
 */
function NotSeated({ guests, sizes, chosen, onSeat }: NotSeatedProps) {
  const [query, setQuery] = useState('')
  const matches = families(guests).filter((f) => f.tickets.some((g) => matchTicket(g, query, 'all')))
  const target = chosen && chosen.shape !== 'stage' ? chosen : null
  return (
    <section aria-labelledby="not-seated" className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
      <h2 id="not-seated" className="text-lg font-extrabold">
        Not seated <span className="text-sm font-semibold text-note-ink">{guests.length}</span>
      </h2>
      {guests.length > 0 && !target && <p className="text-sm text-muted">Open a table on the map, then click Seat. Or drag a name onto a table.</p>}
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
          {matches.slice(0, LIST_MAX).map((f) => {
            const list = f.tickets.map((g) => g.ticket)
            const total = sizes.get(groupKey(f.name))?.total ?? list.length
            const who = list.length > 1 ? `${f.name} (${list.length} tickets)` : `${f.name} (${list[0]})`
            return (
              <li
                key={list[0]}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(GUEST_DRAG, list.join(','))
                  e.dataTransfer.effectAllowed = 'move'
                }}
                className="flex min-h-10 cursor-grab items-center gap-2 py-1 active:cursor-grabbing"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px]">
                    {f.name}
                    {total > 1 && (
                      <span className="ml-1.5 text-sm font-bold text-ink">
                        {list.length === total ? `· ${total} tickets` : `· ${list.length} of ${total} left`}
                      </span>
                    )}
                  </span>
                  <span className="truncate text-sm font-semibold text-muted tabular-nums">{list.join(', ')}</span>
                </span>
                <button
                  type="button"
                  disabled={!target}
                  onClick={() => target && onSeat(list, target.id)}
                  aria-label={target ? `Seat ${who} at Table ${target.name}` : `Seat ${who}: open a table first`}
                  className="h-8 shrink-0 cursor-pointer rounded-lg border border-line-strong px-3 text-sm font-semibold transition-colors duration-200 hover:bg-soft disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Seat
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {matches.length > LIST_MAX && <p className="text-sm text-muted">{matches.length - LIST_MAX} more. Search to find them.</p>}
      {guests.length > 0 && !matches.length && <p className="text-sm text-muted">No one matches.</p>}
    </section>
  )
}
