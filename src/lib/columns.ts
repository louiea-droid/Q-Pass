import type { GuestColumn } from './types'

export const MAX_COLUMNS = 10

// Names the guest table already uses; an extra column can't take one (any case). "Notes" counts as Note.
const TAKEN: Record<string, string> = {
  ticket: 'Ticket', 'ticket type': 'Ticket type', name: 'Name', note: 'Note', notes: 'Note', table: 'Table',
  address: 'Address', info: 'Address', details: 'Address', // uploads read Info and Details as Address
}

/** "c1", "c2"…: one more than the highest so far, so a removed column's id is never handed to a new one. */
export const nextColumnId = (columns: Pick<GuestColumn, 'id'>[]) =>
  `c${Math.max(0, ...columns.map((c) => Number(c.id.slice(1)) || 0)) + 1}`

/** Trimmed names; rows left blank are dropped. */
export const cleanColumns = (columns: GuestColumn[]): GuestColumn[] =>
  columns.map((c) => ({ id: c.id, name: c.name.trim() })).filter((c) => c.name)

/** What's wrong with this list of extra columns, in words for the admin; null when it's fine. */
/** `saved` = the event's current columns: one that keeps its id and name may keep a reserved name (it was there before). */
export function columnsProblem(columns: GuestColumn[], saved: GuestColumn[] = []): string | null {
  // Ids come from the app (c1, c2…), never from typing: anything else means a stale or crafted request.
  const ids = columns.map((c) => c.id)
  if (ids.some((id) => typeof id !== 'string' || !/^c\d+$/.test(id)) || new Set(ids).size !== ids.length)
    return 'Something went wrong with the columns. Reload the page and try again.'
  const list = cleanColumns(columns)
  if (list.length > MAX_COLUMNS) return `Up to ${MAX_COLUMNS} extra columns.`
  const seen = new Set<string>()
  for (const c of list) {
    const key = c.name.toLowerCase()
    if (c.name.length > 30) return 'Keep column names to 30 characters.'
    const kept = saved.some((s) => s.id === c.id && s.name.trim().toLowerCase() === key)
    if (TAKEN[key] && !kept) return `${TAKEN[key]} is already a column.`
    if (seen.has(key)) return `Two columns are both called ${c.name}.`
    seen.add(key)
  }
  return null
}

/** A table row's cells: name, info (Address), notes, and "x:<id>" for each extra column. */
export type TicketCells = { name: string; info: string; notes: string } & Record<string, string>

/** The cells that differ from what's saved, as an update: name/info/notes as they are, extra columns under `extra` by id. */
export function ticketChanges(draft: TicketCells, saved: TicketCells) {
  const changed = Object.keys(draft).filter((k) => draft[k] !== saved[k])
  const extra = Object.fromEntries(changed.filter((k) => k.startsWith('x:')).map((k) => [k.slice(2), draft[k]]))
  return {
    ...Object.fromEntries((['name', 'info', 'notes'] as const).filter((k) => changed.includes(k)).map((k) => [k, draft[k]])),
    ...(Object.keys(extra).length && { extra }),
  }
}
