import { expect, test } from 'vitest'
import { QUEUE_KEY, SEATING_KEY, checkOffline, drain, enqueue, isNetworkError, clearSeating, readQueue, readSeating, saveSeating } from './offline'

const fakeStorage = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}
const scan = (value: string) => ({ event: 'TAC Gala', method: 'QR' as const, value, at: '2027-01-03T10:00:00Z' })

test('readQueue gives an empty queue for a missing key or bad JSON', () => {
  const s = fakeStorage()
  expect(readQueue(s)).toEqual([])
  s.setItem(QUEUE_KEY, 'not json')
  expect(readQueue(s)).toEqual([])
})

test('enqueue keeps scans in order with distinct ids', () => {
  const s = fakeStorage()
  enqueue(s, scan('a'))
  enqueue(s, scan('b'))
  const q = readQueue(s)
  expect(q.map((x) => x.value)).toEqual(['a', 'b'])
  expect(q[0].id).not.toBe(q[1].id)
})

test('drain sends everything and empties the queue', async () => {
  const s = fakeStorage()
  enqueue(s, scan('a'))
  enqueue(s, scan('b'))
  const sent: string[] = []
  expect(await drain(s, async (q) => void sent.push(q.value))).toEqual({ sent: 2, left: 0 })
  expect(sent).toEqual(['a', 'b'])
  expect(readQueue(s)).toEqual([])
})

test('drain stops at the first failure and keeps it and the rest, in order', async () => {
  const s = fakeStorage()
  for (const v of ['a', 'b', 'c']) enqueue(s, scan(v))
  const result = await drain(s, async (q) => {
    if (q.value === 'b') throw new TypeError('Failed to fetch')
  })
  expect(result).toEqual({ sent: 1, left: 2 })
  expect(readQueue(s).map((x) => x.value)).toEqual(['b', 'c'])
})

test('a scan queued while draining is kept', async () => {
  const s = fakeStorage()
  enqueue(s, scan('a'))
  const sent: string[] = []
  await drain(s, async (q) => {
    sent.push(q.value)
    if (q.value === 'a') enqueue(s, scan('new'))
  })
  // 'new' was queued mid-run and not lost: it went out in the same run, after 'a'.
  expect(sent).toEqual(['a', 'new'])
  expect(readQueue(s)).toEqual([])
})

test('isNetworkError: offline, or a failed request (Chrome and Safari wording); not a server error', () => {
  expect(isNetworkError(new Error('x'), false)).toBe(true)
  expect(isNetworkError(new TypeError('Failed to fetch'), true)).toBe(true)
  expect(isNetworkError(new Error('Load failed'), true)).toBe(true)
  expect(isNetworkError(new Error('Event not found'), true)).toBe(false)
})

test('isNetworkError: a request the phone cancelled after waiting too long counts as offline', () => {
  expect(isNetworkError(new DOMException('The operation was aborted.', 'AbortError'), true)).toBe(true)
})

test('checkOffline: the phone stops codes it already knows are wrong, and a ticket scanned twice offline', () => {
  const qr = (value: string) => ({ event: 'TAC Gala', method: 'QR' as const, value, at: '' })
  const typed = (value: string) => ({ event: 'TAC Gala', method: 'manual' as const, value, at: '' })
  const queued = [{ ...qr('TAC Gala-0057'), id: '1' }]
  expect(checkOffline([], qr('TAC Gala-0058'))).toBe('ok')
  expect(checkOffline([], qr('https://example.com/poster'))).toBe('not_ticket')
  expect(checkOffline([], qr('Youth Camp-0058'))).toBe('wrong_event')
  expect(checkOffline([], typed('abc'))).toBe('not_ticket')
  expect(checkOffline(queued, qr('TAC Gala-0057'))).toBe('duplicate')
  expect(checkOffline(queued, typed('57'))).toBe('duplicate')
})

test('enqueue: when the phone storage is full it reports failure instead of losing the scan silently', () => {
  const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError') } }
  expect(enqueue(full, scan('a'))).toBeNull()
})

test('checkOffline reads category tickets, and an event name ending in a letter', () => {
  const scan = (event: string, value: string) => ({ event, value, method: 'QR' as const, at: '' })
  expect(checkOffline([], scan('Feast', 'Feast-K0001'))).toBe('ok')
  expect(checkOffline([], scan('Feast', 'Feast-K-0001'), ['K'])).toBe('ok') // printed before the dash went
  expect(checkOffline([], scan('Fest-B', 'Fest-B-0001'))).toBe('ok')
})

test('offline, an old dashed code reads as this event only if the event has that letter', () => {
  const scan = (event: string, value: string) => ({ event, value, method: 'QR' as const, at: '' })
  expect(checkOffline([], scan('Fest', 'Fest-A-0001'), [])).toBe('wrong_event')
  expect(checkOffline([], scan('Fest', 'Fest-A-0001'), ['A'])).toBe('ok')
})

test('saved seating reads back; missing, bad or wrong-shaped data gives null', () => {
  const s = fakeStorage()
  const data = { tables: [{ id: 't1', name: '1', shape: 'round' as const, seats: 10, x: 0.5, y: 0.5 }], guests: [{ ticket: 'A0001', name: 'Ann', tableId: 't1' }] }
  expect(readSeating(s, 'Gala')).toBeNull()
  saveSeating(s, 'Gala', data)
  expect(readSeating(s, 'Gala')).toEqual(data)
  s.setItem(SEATING_KEY('Gala'), 'not json')
  expect(readSeating(s, 'Gala')).toBeNull()
  s.setItem(SEATING_KEY('Gala'), '{"tables":1}')
  expect(readSeating(s, 'Gala')).toBeNull()
})
test('readSeating rejects a copy with a malformed guest or table', () => {
  const s = fakeStorage()
  const put = (d: unknown) => s.setItem(SEATING_KEY('Gala'), JSON.stringify(d))
  const ok = { id: 't1', name: '1', shape: 'round', seats: 10, x: 0.5, y: 0.5 }
  put({ tables: [ok], guests: [{ ticket: 'A0001', name: 'Ann' }] })
  expect(readSeating(s, 'Gala')).toBeNull()
  put({ tables: [ok], guests: [null] })
  expect(readSeating(s, 'Gala')).toBeNull()
  put({ tables: [null], guests: [] })
  expect(readSeating(s, 'Gala')).toBeNull()
  put({ tables: [{ name: '1' }], guests: [] })
  expect(readSeating(s, 'Gala')).toBeNull()
})

test('clearSeating removes every saved seating copy and nothing else', () => {
  const m = new Map<string, string>([['qpass-seating:A', '1'], ['qpass-seating:B', '2'], [QUEUE_KEY, '[]']])
  const st = {
    get length() { return m.size },
    key: (i: number) => [...m.keys()][i] ?? null,
    removeItem: (k: string) => void m.delete(k),
  }
  clearSeating(st)
  expect([...m.keys()]).toEqual([QUEUE_KEY])
})

test('saveSeating swallows storage errors', () => {
  const full = { getItem: () => null, setItem: () => { throw new Error('quota') } }
  expect(() => saveSeating(full, 'Gala', { tables: [], guests: [] })).not.toThrow()
})
