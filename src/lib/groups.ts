// A group (family) = the tickets in an event that carry the same name.
import { MAX_TICKETS } from './qr'

type T = { ticket: string; name: string; checkedInAt: string }

export const groupKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()

export function groupCounts(tickets: T[]): Map<string, { total: number; here: number }> {
  const out = new Map<string, { total: number; here: number }>()
  for (const t of tickets) {
    const k = groupKey(t.name)
    if (!k) continue
    const g = out.get(k) ?? { total: 0, here: 0 }
    g.total++
    if (t.checkedInAt) g.here++
    out.set(k, g)
  }
  return out
}

/** Tickets grouped by name (a family), in the order each name first comes; `name` is its first spelling. */
export function families<G extends { name: string }>(tickets: G[]): { name: string; tickets: G[] }[] {
  const out = new Map<string, { name: string; tickets: G[] }>()
  for (const t of tickets) {
    const k = groupKey(t.name)
    const f = out.get(k)
    if (f) f.tickets.push(t)
    else out.set(k, { name: t.name.trim(), tickets: [t] })
  }
  return [...out.values()]
}

const pad = (n: number) => String(n).padStart(4, '0')

/**
 * Ticket numbers as typed by an admin: "12, 57 103" or "10-14" runs. Tickets are handed out at random.
 * With category letters: "A12, k5", runs "K10-14" or "K10–K14" (one letter per run).
 */
export function parseTicketList(text: string): { numbers: string[]; invalid: string[] } {
  const numbers: string[] = []
  const invalid: string[] = []
  for (const token of text.replace(/\s*([-–])\s*/g, '$1').split(/[\s,;]+/).filter(Boolean)) {
    const m = /^(?:([A-Za-z])-?)?(\d{1,9})(?:[-–](?:([A-Za-z])-?)?(\d{1,9}))?$/.exec(token)
    const letter = m?.[1]?.toUpperCase() ?? ''
    const endLetter = m?.[3]?.toUpperCase() ?? ''
    const id = (n: number) => letter + pad(n)
    const from = Number(m?.[2]), to = Number(m?.[4])
    if (m && m[4] === undefined) numbers.push(id(from))
    // A run longer than any event (a typo like 1-100000000) would freeze the page.
    else if (m && (!endLetter || endLetter === letter) && from <= to && to - from < MAX_TICKETS)
      for (let n = from; n <= to; n++) numbers.push(id(n))
    else invalid.push(token)
  }
  return { numbers: [...new Set(numbers)], invalid }
}

/** Which of `numbers` can go to `name`, and what's in the way. */
export function planGive(
  tickets: { ticket: string; name: string }[],
  numbers: string[],
  name: string,
): { tickets: string[]; taken: { ticket: string; name: string }[]; missing: string[] } {
  const byNumber = new Map(tickets.map((t) => [t.ticket, t]))
  return {
    tickets: numbers.filter((n) => byNumber.has(n)),
    taken: numbers
      .map((n) => byNumber.get(n))
      .filter((t): t is { ticket: string; name: string } => !!t && !!t.name.trim() && groupKey(t.name) !== groupKey(name))
      .map((t) => ({ ticket: t.ticket, name: t.name })),
    missing: numbers.filter((n) => !byNumber.has(n)),
  }
}
