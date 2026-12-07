import { MAX_TICKETS } from './qr'
import type { Category, EventInfo } from './types'

type HasCategories = Pick<EventInfo, 'categories'>

/** "K0001" → "K"; plain "0001" → "". */
export const ticketLetter = (ticket: string) => (/^([A-Z])\d/.exec(ticket)?.[1] ?? '')

export const categoryOf = (event: HasCategories, ticket: string): Category | undefined => {
  const letter = ticketLetter(ticket)
  return letter ? event.categories.find((c) => c.letter === letter) : undefined
}

/** "K0012 · Kids", or just the number on plain events. */
export function ticketLabel(event: HasCategories, ticket: string): string {
  const c = categoryOf(event, ticket)
  return c ? `${ticket} · ${c.name}` : ticket
}

const size = (from: string, to: string) => Number(to) - Number(from) + 1

export const eventTicketCount = (e: EventInfo) =>
  e.categories.length ? e.categories.reduce((n, c) => n + size(c.from, c.to), 0) : size(e.ticketFrom, e.ticketTo)

/** What's wrong with adding `c` next to `existing`, in words for the admin; null when it's fine. */
export function categoryProblem(existing: Category[], c: Category): string | null {
  const name = c.name.trim()
  if (!name) return 'Give the ticket type a name.'
  if (name.length > 20) return 'Keep the ticket type name to 20 characters.'
  if (!/^[A-Z]$/.test(c.letter)) return 'The letter must be one letter, A to Z.'
  if (existing.some((x) => x.letter === c.letter)) return `Letter ${c.letter} is already used.`
  if (!/^\d{1,9}$/.test(c.from) || !/^\d{1,9}$/.test(c.to)) return 'Use whole numbers, up to 9 digits.'
  if (Number(c.from) > Number(c.to)) return 'The first ticket must come before the last.'
  if (Number(c.to) - Number(c.from) + 1 > MAX_TICKETS) return `A ticket type can have up to ${MAX_TICKETS.toLocaleString('en')} tickets.`
  return null
}

/** A bare number typed on an event with categories is ambiguous: ask for the letter. */
export function typedTicketProblem(event: HasCategories, ticket: string): string | null {
  if (!event.categories.length || ticketLetter(ticket)) return null
  const n = String(Number(ticket))
  return `Add the letter: ${event.categories.map((c) => `${c.letter}${n}`).join(' or ')}`
}

/** What the ticket box keeps of what was typed: up to 9 digits, after one of the event's letters if one comes right before them. */
export function typedTicketInput(raw: string, letters: string[]): string {
  const digits = raw.replace(/\D/g, '').slice(0, 9)
  // A letter that stands alone (start of the box, or after a space): the "t" ending "Ticket 0057" doesn't count.
  const m = /(?:^|\s)([A-Za-z])[\s#.-]*\d/.exec(raw.trim())
  const letter = m && letters.includes(m[1].toUpperCase()) ? m[1].toUpperCase() : ''
  // Keep a lone letter while it's being typed, before any digits.
  const typedLetter = raw.trim().replace(/-$/, '').toUpperCase() // "K-": the dash goes, the K stays
  const lone = !digits && letters.includes(typedLetter) ? typedLetter : ''
  return (letter || lone) + digits
}

const ticketNumber = (ticket: string) => Number(ticket.replace(/^[A-Z]/, ''))

/** Sort order for tickets: plain ones first, then by category letter, each in number order (A9999 before A10000). */
export const compareTickets = (a: string, b: string) =>
  ticketLetter(a).localeCompare(ticketLetter(b)) || ticketNumber(a) - ticketNumber(b)

/** True when `next` is the ticket right after `prev` in the same category (K0010 → K0011). */
export const followsTicket = (next: string, prev: string) => ticketLetter(next) === ticketLetter(prev) && ticketNumber(next) === ticketNumber(prev) + 1

/** Ticket boxes drop the dash typed after a ticket letter as it's typed: "K-57" → "K57", "A-12, k-5" → "A12, k5". "Mary-Ann" keeps hers. */
export const dropTicketDash = (s: string) => s.replace(/(^|[\s,;–-])([A-Za-z])-/g, '$1$2')

/** One ticket type's change in Edit details: a new name, and/or tickets added (+) or removed (−) at the end; or `delete`: the type and its (unused) tickets go. */
export type TypeChange = { letter: string; name?: string; change?: number; delete?: boolean }

/**
 * What's wrong with changing `cats` this way (and adding `added`), in words for the admin; null when it's fine.
 * The database checks again (removed tickets must be unused); this catches what can be told without it.
 */
export function typeChangesProblem(cats: Category[], changes: TypeChange[], added?: Category): string | null {
  let total = 0
  const after = cats.map((c) => ({ ...c }))
  for (const ch of changes) {
    const c = after.find((x) => x.letter === ch.letter)
    if (!c) return `Ticket type ${ch.letter} isn’t on this event. Reload the page.`
    // Deleted: it drops out, and its letter is free for a new type (printed tickets with it would then scan as that type).
    if (ch.delete) {
      after.splice(after.indexOf(c), 1)
      continue
    }
    if (ch.name !== undefined) {
      const name = ch.name.trim()
      if (!name) return 'Give the ticket type a name.'
      if (name.length > 20) return 'Keep the ticket type name to 20 characters.'
    }
    const n = ch.change ?? 0
    if (!Number.isInteger(n)) return 'Type how many tickets, like 50.'
    const to = Number(c.to) + n
    if (to < Number(c.from)) return `${c.name} has ${size(c.from, c.to).toLocaleString('en')} tickets; keep at least one.`
    if (to > 999_999_999) return 'That goes past the biggest ticket number (9 digits).'
    c.to = String(to)
  }
  if (added) {
    const p = categoryProblem(after, added)
    if (p) return p
    after.push(added)
  }
  if (!after.length) return 'Keep at least one ticket type.'
  total = after.reduce((n, c) => n + size(c.from, c.to), 0)
  if (total > MAX_TICKETS) return `An event can have up to ${MAX_TICKETS.toLocaleString('en')} tickets. This would make ${total.toLocaleString('en')}.`
  return null
}
