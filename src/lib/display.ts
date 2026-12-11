import { compareTickets, ticketLetter } from './categories'
import { normalizeTicket } from './qr'
import type { Category } from './types'
/** The event last shown or picked in this browser: the admin pages read the cookie, the Scanner its saved choice. */
export const EVENT_COOKIE = 'tac-event'
export const SCAN_EVENT_KEY = 'tac-scan-event'
export function rememberEvent(name: string) {
  document.cookie = `${EVENT_COOKIE}=${encodeURIComponent(name)}; path=/; max-age=31536000; samesite=lax`
  try {
    localStorage.setItem(SCAN_EVENT_KEY, name)
  } catch {}
}

/** Names are optional: the ticket number stands in as the headline when there is none. */
export const headline = (t: { ticket?: string; name?: string }) => t.name?.trim() || `Ticket ${t.ticket ?? ''}`.trim()

/** The Desk card's button: "Check in Daniel" (first name), or "Check in 207" for a ticket with no name. */
export const checkInLabel = (t: { ticket: string; name: string }) => `Check in ${t.name.trim().split(/\s+/)[0] || t.ticket}`

/** Handing out a ticket = writing a name on it. */
export const isGiven = (t: { name: string }) => t.name.trim() !== ''

export type TicketFilter = 'all' | 'given' | 'notgiven' | 'in' | 'out'

export function matchTicket(
  t: { ticket: string; name: string; checkedInAt: string },
  query: string,
  filter: TicketFilter,
  letter = '',
): boolean {
  if (letter && ticketLetter(t.ticket) !== letter) return false
  if (filter === 'given' && !isGiven(t)) return false
  if (filter === 'notgiven' && isGiven(t)) return false
  if (filter === 'in' && !t.checkedInAt) return false
  if (filter === 'out' && t.checkedInAt) return false
  const q = query.trim().toLowerCase()
  // "K57" is how people write K0057: compare it as a ticket number too, not only as text.
  const asTicket = /^[a-z]\d+$/.test(q) ? normalizeTicket(q) : null
  return !q || t.ticket === asTicket || t.ticket.toLowerCase().includes(q) || t.name.toLowerCase().includes(q)
}

/** Arrived / total for each category, in the event's order. */
export function categoryCounts(categories: Category[], tickets: { ticket: string; checkedInAt: string }[]) {
  return categories.map((c) => {
    const mine = tickets.filter((t) => ticketLetter(t.ticket) === c.letter)
    return { name: c.name, letter: c.letter, total: mine.length, here: mine.filter((t) => t.checkedInAt).length }
  })
}

/** The desk's headline numbers, from the ticket list (the live refresh then keeps them current). */
export function arrivalCounts(tickets: { name: string; checkedInAt: string }[]) {
  const named = tickets.filter(isGiven)
  return {
    total: tickets.length,
    named: named.length,
    namedCheckedIn: named.filter((t) => t.checkedInAt).length,
    checkedIn: tickets.filter((t) => t.checkedInAt).length,
  }
}

/** Check-ins counted per `minutes` slot, from the first slot with an arrival to the last (quiet slots included). */
export function arrivalBuckets(times: string[], minutes = 15): { start: number; count: number }[] {
  const step = minutes * 60_000
  const counts = new Map<number, number>()
  for (const t of times) {
    const ms = Date.parse(t)
    if (Number.isNaN(ms)) continue
    const start = Math.floor(ms / step) * step
    counts.set(start, (counts.get(start) ?? 0) + 1)
  }
  if (!counts.size) return []
  const first = Math.min(...counts.keys())
  const last = Math.max(...counts.keys())
  const out = []
  for (let s = first; s <= last; s += step) out.push({ start: s, count: counts.get(s) ?? 0 })
  return out
}

const SLOTS = [15, 30, 60, 120, 240, 360, 720, 1440]

/**
 * Arrivals in the smallest slot (15 min, 30 min, 1 h, 2 h…) that keeps the chart to `maxBars` bars, so it fits its card:
 * an evening stays at 15 minutes; check-ins spread over days (tests, a multi-day event) get bigger slots.
 */
export function arrivalSlots(times: string[], maxBars = 48): { minutes: number; buckets: { start: number; count: number }[] } {
  for (const minutes of SLOTS) {
    const buckets = arrivalBuckets(times, minutes)
    if (buckets.length <= maxBars || minutes === SLOTS.at(-1)) return { minutes, buckets }
  }
  return { minutes: 15, buckets: [] }
}

/** Guests with a name on their ticket who never checked in, in ticket order. */
export const noShows = <T extends { ticket: string; name: string; checkedInAt: string }>(tickets: T[]): T[] =>
  tickets.filter((t) => isGiven(t) && !t.checkedInAt).sort((a, b) => compareTickets(a.ticket, b.ticket))

/** Events offered in a "switch event" picker: open ones, plus the one on screen (it may be closed). */
export const pickableEvents = (events: { name: string; status: string }[], current: string): string[] =>
  events.filter((e) => e.status === 'open' || e.name === current).map((e) => e.name)

/** "Luwi" and "luwi " are one person: merge their counts under the spelling with the most check-ins. */
export function mergeStaff(rows: { name: string; count: number }[]): { name: string; count: number }[] {
  const byKey = new Map<string, { name: string; count: number; top: number }>()
  for (const r of rows) {
    const key = r.name.trim().toLowerCase()
    const s = byKey.get(key)
    if (!s) byKey.set(key, { name: r.name.trim(), count: r.count, top: r.count })
    else {
      s.count += r.count
      if (r.count > s.top) Object.assign(s, { name: r.name.trim(), top: r.count })
    }
  }
  return [...byKey.values()].map(({ name, count }) => ({ name, count })).sort((a, b) => b.count - a.count)
}
