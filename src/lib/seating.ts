import { isGiven, matchTicket, type TicketFilter } from './display'
import type { Room, SeatGuest, SeatTable, Ticket } from './types'

export const MAX_TABLES = 200
export const MAX_SEATS = 50

/**
 * "t" plus the clock in ms (or one more than the highest id, if that's bigger). Only the highest id would come
 * back after that table is deleted, and a stale tab could then seat guests at the new table; the clock never does.
 */
export const nextTableId = (tables: Pick<SeatTable, 'id'>[], now = Date.now()) =>
  `t${Math.max(Math.max(0, ...tables.map((t) => Number(t.id.slice(1)) || 0)) + 1, now)}`

/** Names match without regard to case or spaces: "VIP 1" is "vip1". */
export const tableKey = (name: string) => name.toLowerCase().replace(/\s+/g, '')

/** A new table's name: the lowest number no table is called yet. */
export function nextTableName(tables: Pick<SeatTable, 'name'>[]): string {
  const used = new Set(tables.map((t) => tableKey(t.name)))
  let n = 1
  while (used.has(String(n))) n++
  return String(n)
}

/** The biggest a floor plan gets: 3 rooms across and 3 down. */
export const ROOM_MAX = 3
const half = (n: unknown) => Math.min(ROOM_MAX, Math.max(1, Math.round(Number(n) * 2) / 2 || 1))

/** A saved room size made safe: half-room steps from 1 to 3; the normal room when missing or broken (before the schema update). */
export const roomOf = (raw: unknown): Room => {
  const r = (raw ?? {}) as Partial<Record<'w' | 'h', unknown>>
  return { w: half(r.w), h: half(r.h) }
}

/** Shrinking takes the right half-room first, then the bottom one. ok is false while a table stands in that strip. Null at 1 × 1. */
export function nextShrink(room: Room, tables: Pick<SeatTable, 'x' | 'y'>[]): { room: Room; ok: boolean } | null {
  if (room.w > 1) return { room: { ...room, w: room.w - 0.5 }, ok: tables.every((t) => t.x <= room.w - 0.5) }
  if (room.h > 1) return { room: { ...room, h: room.h - 0.5 }, ok: tables.every((t) => t.y <= room.h - 0.5) }
  return null
}

/** Trimmed names, positions kept on the plan (0 to 3 rooms), no seats on a stage, and an angle only on a turned long table. */
export const cleanTables = (tables: SeatTable[]): SeatTable[] =>
  tables.map(({ angle, ...t }) => ({
    ...t, name: t.name.trim(), x: Math.min(ROOM_MAX, Math.max(0, t.x)), y: Math.min(ROOM_MAX, Math.max(0, t.y)),
    seats: t.shape === 'stage' ? 0 : t.seats, ...(t.shape === 'long' && angle ? { angle } : {}),
  }))

/** What's wrong with this list of tables, in words for the admin; null when it's fine. */
export function tablesProblem(tables: SeatTable[]): string | null {
  if (tables.length > MAX_TABLES) return `Up to ${MAX_TABLES} tables.`
  // Ids and shapes come from the app, never from typing: anything else means a stale or crafted request.
  const ids = tables.map((t) => t.id)
  if (
    ids.some((id) => typeof id !== 'string' || !/^t\d+$/.test(id)) || new Set(ids).size !== ids.length ||
    tables.some((t) => !['round', 'long', 'stage'].includes(t.shape) || typeof t.name !== 'string' ||
      !Number.isFinite(t.x) || !Number.isFinite(t.y) || !Number.isInteger(t.seats) ||
      (t.angle !== undefined && (t.shape !== 'long' || ![0, 45, 90, 135].includes(t.angle))))
  ) return 'Something went wrong with the tables. Reload the page and try again.'
  const seen = new Set<string>()
  for (const t of cleanTables(tables)) {
    if (t.shape === 'stage') continue
    if (!t.name) return 'Every table needs a name.'
    if (t.name.length > 30) return 'Keep table names to 30 characters.'
    if (!Number.isInteger(t.seats) || t.seats < 1 || t.seats > MAX_SEATS) return `A table has 1 to ${MAX_SEATS} seats.`
    const key = tableKey(t.name)
    if (seen.has(key)) return `Two tables are both called ${t.name}.`
    seen.add(key)
  }
  return null
}

/** The table with this name (any case or spacing); never the stage. */
export const findTable = (tables: SeatTable[], name: string) => {
  const seats = tables.filter((t) => t.shape !== 'stage')
  const key = tableKey(name)
  // A leading word "table" is optional: "Table 4" finds table 4, unless a table is really called "Table 4".
  return seats.find((t) => tableKey(t.name) === key) ?? seats.find((t) => tableKey(t.name) === key.replace(/^table/, ''))
}

/** A table's name from its id; '' for an unknown or empty id. */
/** Tables guests can sit at (not the stage), by name: 2 before 10. filter makes a copy, so sort can't touch `tables`
 *  (and toSorted would crash older browsers). */
export const realTables = (tables: SeatTable[]) =>
  tables.filter((t) => t.shape !== 'stage').sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))

export const tableName = (tables: SeatTable[], id: string) => tables.find((t) => t.id === id)?.name ?? ''

/** Does a search like "13" or "Table 13" name this table? The whole name only, any case. */
export function matchesTable(name: string, query: string): boolean {
  // Like findTable: case and spaces don't count, and a leading "table" is dropped on both sides ("Table 4" is 4).
  const bare = (s: string) => tableKey(s).replace(/^table(?=.)/, '')
  return !!tableKey(query) && !!tableKey(name) && bare(query) === bare(name)
}

/** The Desk's guest search: guests at a table the search names come first, then the usual name/ticket matches. */
export function guestMatches<T extends Ticket>(tickets: T[], tables: SeatTable[], query: string, filter: TicketFilter): T[] {
  const atTable = (t: T) => matchesTable(tableName(tables, t.tableId), query)
  const seated = tickets.filter((t) => matchTicket(t, '', filter) && atTable(t))
  return [...seated, ...tickets.filter((t) => !atTable(t) && matchTicket(t, query, filter))]
}

/** How many tickets sit at each table, by table id. An id of a table that's gone (or the stage) isn't counted. */
export function seatedCounts(tickets: Pick<Ticket, 'tableId'>[], tables: SeatTable[]): Map<string, number> {
  const live = new Set(tables.filter((t) => t.shape !== 'stage').map((t) => t.id))
  const counts = new Map<string, number>()
  for (const { tableId } of tickets) if (live.has(tableId)) counts.set(tableId, (counts.get(tableId) ?? 0) + 1)
  return counts
}

/** How many guests have arrived at each table tonight (checked in), by table id. Gone tables and the stage aren't counted. */
export const arrivedByTable = (tables: SeatTable[], tickets: Pick<Ticket, 'tableId' | 'checkedInAt'>[]) =>
  seatedCounts(tickets.filter((t) => t.checkedInAt), tables)

/** The Desk's table tiles, from who has arrived: tables nobody has arrived at, and tables with seats free right now. */
export function tablesTonight(tables: SeatTable[], tickets: Pick<Ticket, 'tableId' | 'checkedInAt'>[]) {
  const here = arrivedByTable(tables, tickets)
  const real = realTables(tables)
  const free = real.map((table) => ({ table, free: Math.max(0, table.seats - (here.get(table.id) ?? 0)) })).filter((f) => f.free > 0)
  // Every table, for seating a walk-in: ones with guests and room first (most room first), then empty ones, then full ones.
  const rank = { room: 0, empty: 1, full: 2 } as const
  const all = real
    .map((table) => {
      const free = Math.max(0, table.seats - (here.get(table.id) ?? 0))
      return { table, free, state: (!here.has(table.id) ? 'empty' : free ? 'room' : 'full') as keyof typeof rank }
    })
    .sort((a, b) => rank[a.state] - rank[b.state] || (a.state === 'room' ? b.free - a.free : 0))
  return { count: real.length, empty: real.filter((t) => !here.has(t.id)), free, freeSeats: free.reduce((n, f) => n + f.free, 0), all }
}

/** Guests matching a name or ticket number, with their table (none if unseated, deleted or the stage). */
export function searchGuests(guests: SeatGuest[], tables: SeatTable[], query: string, limit = 8): { guest: SeatGuest; table: SeatTable | undefined; count: number }[] {
  if (!query.trim()) return []
  const rows = new Map<string, { guest: SeatGuest; table: SeatTable | undefined; count: number }>()
  for (const guest of guests) {
    if (!matchTicket({ ...guest, checkedInAt: '' }, query, 'all')) continue
    // The scanner's copy has no ticket numbers, so a group's tickets at one table would be identical rows: make them one.
    const key = guest.ticket || `${guest.name.trim().toLowerCase()}\n${guest.tableId}`
    const row = rows.get(key)
    if (row) row.count++
    else rows.set(key, { guest, table: tables.find((t) => t.id === guest.tableId && t.shape !== 'stage'), count: 1 })
  }
  return [...rows.values()].slice(0, limit)
}

/** Named tickets only, cut down to what the scanner needs. */
export const seatingGuests = (tickets: Ticket[]): SeatGuest[] =>
  tickets.filter(isGiven).map(({ ticket, name, tableId }) => ({ ticket, name, tableId }))

/** A long table's next angle: 45° more each time, back to 0 after 135. */
export const nextAngle = (a?: number) => (((a ?? 0) + 45) % 180) as 0 | 45 | 90 | 135
