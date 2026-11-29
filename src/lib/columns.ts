import type { GuestColumn } from './types'

export const MAX_COLUMNS = 10

// Names the guest table already uses; an extra column can't take one (any case). "Notes" counts as Note.
const TAKEN: Record<string, string> = { ticket: 'Ticket', 'ticket type': 'Ticket type', name: 'Name', address: 'Address', note: 'Note', notes: 'Note' }

/** "c1", "c2"…: one more than the highest so far, so a removed column's id is never handed to a new one. */
export const nextColumnId = (columns: Pick<GuestColumn, 'id'>[]) =>
  `c${Math.max(0, ...columns.map((c) => Number(c.id.slice(1)) || 0)) + 1}`

/** Trimmed names; rows left blank are dropped. */
export const cleanColumns = (columns: GuestColumn[]): GuestColumn[] =>
  columns.map((c) => ({ id: c.id, name: c.name.trim() })).filter((c) => c.name)

/** What's wrong with this list of extra columns, in words for the admin; null when it's fine. */
export function columnsProblem(columns: GuestColumn[]): string | null {
  const list = cleanColumns(columns)
  if (list.length > MAX_COLUMNS) return `Up to ${MAX_COLUMNS} extra columns.`
  const seen = new Set<string>()
  for (const c of list) {
    const key = c.name.toLowerCase()
    if (c.name.length > 30) return 'Keep column names to 30 characters.'
    if (TAKEN[key]) return `${TAKEN[key]} is already a column.`
    if (seen.has(key)) return `Two columns are both called ${c.name}.`
    seen.add(key)
  }
  return null
}
