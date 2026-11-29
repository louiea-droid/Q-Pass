const RESERVED = ['staff', 'events', 'log']

/** Most tickets one event can have: they are all created (and their QR codes zipped) in one go. */
export const MAX_TICKETS = 10_000

const pad = (digits: string) => String(Number(digits)).padStart(4, '0')

/**
 * Any whole number up to 9 digits, at least 4 digits long: 57 → "0057", 012345 → "12345".
 * With a category letter in front: "k57", "k 57", "K-0057" → "K-0057".
 */
export function normalizeTicket(v: string | number): string | null {
  const s = String(v).trim()
  if (/^\d{1,9}$/.test(s)) return pad(s)
  const m = /^([A-Za-z])[\s-]?(\d{1,9})$/.exec(s)
  return m ? `${m[1].toUpperCase()}-${pad(m[2])}` : null
}

export const makePayload = (event: string, ticket: string) => `${event}-${ticket}`

/**
 * "<event>-<ticket>". A payload like "Fest-B-0001" splits two ways (event "Fest-B" ticket 0001,
 * or event "Fest" ticket B-0001): the split matching `currentEvent` wins, else the letter form.
 */
export function parsePayload(text: string, currentEvent?: string): { event: string; ticket: string } | null {
  const options = [/^(.+)-([A-Z]-\d{4,9})$/, /^(.+)-(\d{4,9})$/]
    .map((re) => re.exec(text))
    .filter((m): m is RegExpExecArray => !!m && isValidEventName(m[1]))
    .map((m) => ({ event: m[1], ticket: normalizeTicket(m[2])! }))
  return options.find((o) => o.event === currentEvent) ?? options[0] ?? null
}

export function isValidEventName(name: string): boolean {
  return /^[A-Za-z0-9 -]{1,40}$/.test(name) && name.trim() === name && !RESERVED.includes(name.toLowerCase())
}

export function ticketRange(from: string, to: string, letter = ''): string[] {
  const out: string[] = []
  const prefix = letter ? `${letter}-` : ''
  for (let n = Number(from); n <= Number(to); n++) out.push(prefix + String(n).padStart(4, '0'))
  return out
}

/**
 * A name ending in a dash and one letter ("Fest-B") makes its QR codes ("Fest-B-0001") read like a ticket of
 * event "Fest" in category B. New events can't have such names.
 */
export const endsLikeCategory = (name: string) => /\s*-\s*[A-Za-z]$/.test(name.trim())
