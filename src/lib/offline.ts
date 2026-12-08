import { normalizeTicket, parsePayload } from './qr'
import type { SeatingData } from './types'

/** A scan the phone couldn't send: kept in local storage and sent once the internet is back. `by` is who scanned it. */
export type QueuedScan = { id: string; event: string; method: 'QR' | 'manual'; value: string; at: string; by?: string }

export const QUEUE_KEY = 'qpass-offline-queue'

type Read = Pick<Storage, 'getItem'>
type ReadWrite = Pick<Storage, 'getItem' | 'setItem'>

export function readQueue(s: Read): QueuedScan[] {
  try {
    const q = JSON.parse(s.getItem(QUEUE_KEY) ?? '[]')
    return Array.isArray(q) ? q : []
  } catch {
    return []
  }
}

const save = (s: ReadWrite, q: QueuedScan[]) => s.setItem(QUEUE_KEY, JSON.stringify(q))

/** Adds a scan; null when the phone can't store it (storage full or blocked), so the caller can say so. */
export function enqueue(s: ReadWrite, scan: Omit<QueuedScan, 'id'>): QueuedScan[] | null {
  const q = [...readQueue(s), { ...scan, id: crypto.randomUUID() }]
  try {
    save(s, q)
    return q
  } catch {
    return null
  }
}

/**
 * Sends the oldest scan first. Each is removed only after it is sent; the first failure stops the run.
 * ponytail: a scan that fails for good (e.g. the server keeps answering with an error)
 * holds up the rest until the page is reloaded. Upgrade path: drop or set aside items after N non-network failures.
 */
export async function drain(s: ReadWrite, send: (q: QueuedScan) => Promise<void>): Promise<{ sent: number; left: number }> {
  let sent = 0
  for (;;) {
    const next = readQueue(s)[0]
    if (!next) break
    try {
      await send(next)
    } catch {
      break
    }
    // Re-read: scans may have been queued while this one was sending.
    save(s, readQueue(s).filter((x) => x.id !== next.id))
    sent++
  }
  return { sent, left: readQueue(s).length }
}

/**
 * Offline, the request never reached the server (Chrome: "Failed to fetch", Safari: "Load failed"),
 * or the phone gave up waiting and cancelled it (AbortError): on weak Wi-Fi requests hang instead of failing.
 */
export function isNetworkError(e: unknown, online: boolean): boolean {
  return !online || (e as Error)?.name === 'AbortError' || /fetch|network|load failed|connection/i.test(String((e as Error)?.message ?? e))
}

/** `letters`: the event's ticket type letters. An old dashed code ("Fest-A-0001") is this event's A0001 only if it has an A. */
const ticketOf = (s: Omit<QueuedScan, 'id'>, letters?: string[]) => {
  if (s.method === 'QR') {
    const p = parsePayload(s.value, s.event)
    if (p?.oldDash && letters && !letters.includes(p.ticket[0])) return { event: `${p.event}-${p.ticket[0]}`, ticket: p.ticket.slice(1) }
    return p
  }
  const ticket = normalizeTicket(s.value)
  return ticket ? { event: s.event, ticket } : null
}

/**
 * What the phone can tell on its own before saving a scan offline: not a ticket, another event's ticket,
 * or a ticket already saved offline for this event. Only 'ok' should be saved and waved in.
 */
export function checkOffline(
  queue: QueuedScan[],
  scan: Omit<QueuedScan, 'id'>,
  letters: string[] = [],
): 'ok' | 'not_ticket' | 'wrong_event' | 'duplicate' {
  const t = ticketOf(scan, letters)
  if (!t) return 'not_ticket'
  if (t.event !== scan.event) return 'wrong_event'
  return queue.some((q) => q.event === scan.event && ticketOf(q)?.ticket === t.ticket) ? 'duplicate' : 'ok'
}

export const SEATING_KEY = (event: string) => `qpass-seating:${event}`

/** The saved map and guest list for this event; null when missing, unreadable or not the right shape. */
export function readSeating(s: Read, event: string): SeatingData | null {
  try {
    const d = JSON.parse(s.getItem(SEATING_KEY(event)) ?? 'null')
    const str = (v: unknown) => typeof v === 'string'
    const ok =
      Array.isArray(d?.tables) &&
      Array.isArray(d?.guests) &&
      d.tables.every((t: { id?: unknown } | null) => !!t && typeof t === 'object' && str(t.id)) &&
      d.guests.every((g: { ticket?: unknown; name?: unknown; tableId?: unknown } | null) => !!g && str(g.ticket) && str(g.name) && str(g.tableId))
    return ok ? d : null
  } catch {
    return null
  }
}

/** Forgets every saved seating copy (guest names); called on sign-out. */
export function clearSeating(s: Pick<Storage, 'length' | 'key' | 'removeItem'>): void {
  const keys = Array.from({ length: s.length }, (_, i) => s.key(i)).filter((k): k is string => !!k?.startsWith('qpass-seating:'))
  keys.forEach((k) => s.removeItem(k))
}

/** Keeps a copy for offline use; a full or blocked storage just means no copy. */
export function saveSeating(s: ReadWrite, event: string, data: SeatingData): void {
  try {
    s.setItem(SEATING_KEY(event), JSON.stringify(data))
  } catch {}
}
