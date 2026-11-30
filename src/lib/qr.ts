const RESERVED = ['staff', 'events', 'log']

/** Most tickets one event can have: they are all created (and their QR codes zipped) in one go. */
export const MAX_TICKETS = 10_000

const pad = (digits: string) => String(Number(digits)).padStart(4, '0')

/**
 * Any whole number up to 9 digits, at least 4 digits long: 57 → "0057", 012345 → "12345".
 * With a ticket type letter in front: "k57", "k 57", "K-0057" → "K0057".
 */
export function normalizeTicket(v: string | number): string | null {
  const s = String(v).trim()
  if (/^\d{1,9}$/.test(s)) return pad(s)
  const m = /^([A-Za-z])[\s-]?(\d{1,9})$/.exec(s)
  return m ? m[1].toUpperCase() + pad(m[2]) : null
}

export const makePayload = (event: string, ticket: string) => `${event}-${ticket}`

/**
 * "<event>-<ticket>": the ticket follows the last dash ("Fest-B-0001" is event "Fest-B"; "Fest-B0001" is event "Fest", ticket B0001).
 * Codes printed before tickets lost their dash ("Feast-K-0001") still work when scanned at that event (`currentEvent`);
 * `oldDash` marks that reading, so the server can check no event is really called "Feast-K".
 */
export function parsePayload(text: string, currentEvent?: string): { event: string; ticket: string; oldDash?: true } | null {
  const old = /^(.+)-([A-Z])-(\d{4,9})$/.exec(text)
  if (old && old[1] === currentEvent) return { event: old[1], ticket: normalizeTicket(old[2] + old[3])!, oldDash: true }
  const m = /^(.+)-([A-Z]?\d{4,9})$/.exec(text)
  return m && isValidEventName(m[1]) ? { event: m[1], ticket: normalizeTicket(m[2])! } : null
}

export function isValidEventName(name: string): boolean {
  return /^[A-Za-z0-9 -]{1,40}$/.test(name) && name.trim() === name && !RESERVED.includes(name.toLowerCase())
}

export function ticketRange(from: string, to: string, letter = ''): string[] {
  const out: string[] = []
  for (let n = Number(from); n <= Number(to); n++) out.push(letter + String(n).padStart(4, '0'))
  return out
}
