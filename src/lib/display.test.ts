import { describe, expect, test } from 'vitest'
import { arrivalBuckets, checkInLabel, arrivalSlots, categoryCounts, headline, isGiven, matchTicket, mergeStaff, noShows, pickableEvents } from './display'

test('a named ticket is headed by the name', () => {
  expect(headline({ ticket: '0057', name: 'Juan Dela Cruz' })).toBe('Juan Dela Cruz')
})

test('a ticket without a name is headed by its number, never "no name"', () => {
  expect(headline({ ticket: '0057', name: '' })).toBe('Ticket 0057')
  expect(headline({ ticket: '0057', name: '   ' })).toBe('Ticket 0057')
  expect(headline({ ticket: '0057' })).toBe('Ticket 0057')
})


const tk = (o: Partial<{ ticket: string; name: string; info: string; checkedInAt: string }>) =>
  ({ ticket: '0001', name: '', info: '', checkedInAt: '', ...o })

test('a ticket is given once it has a name', () => {
  expect(isGiven(tk({ name: 'Juan' }))).toBe(true)
  expect(isGiven(tk({ name: '  ' }))).toBe(false)
})

test('filters: given / not given / arrived / not arrived', () => {
  const given = tk({ name: 'Juan' }), blank = tk({}), arrived = tk({ checkedInAt: '2026-11-26T09:00:00Z' })
  expect(matchTicket(given, '', 'given')).toBe(true)
  expect(matchTicket(blank, '', 'given')).toBe(false)
  expect(matchTicket(blank, '', 'notgiven')).toBe(true)
  expect(matchTicket(arrived, '', 'in')).toBe(true)
  expect(matchTicket(arrived, '', 'out')).toBe(false)
  expect(matchTicket(blank, '', 'all')).toBe(true)
})

test('search matches ticket number or name, ignoring case and spaces; never a hidden saved address', () => {
  const t = tk({ ticket: '0057', name: 'Juan Dela Cruz', info: 'Choir' })
  expect(matchTicket(t, '57', 'all')).toBe(true)
  expect(matchTicket(t, ' cruz ', 'all')).toBe(true)
  expect(matchTicket(t, 'CHOIR', 'all')).toBe(false)
  expect(matchTicket(t, 'maria', 'all')).toBe(false)
})

test('arrival counts from the ticket list, so the desk shows real numbers before its first refresh', async () => {
  const { arrivalCounts } = await import('./display')
  const t = (name: string, checkedInAt = '') => ({ ticket: '', name, checkedInAt })
  expect(arrivalCounts([t('Ana', '2026-11-26T09:00:00Z'), t('Juan'), t('', '2026-11-26T09:05:00Z'), t('')])).toEqual({
    total: 4,
    named: 2,
    namedCheckedIn: 1,
    checkedIn: 2,
  })
})

const utc = (hm: string) => Date.parse(`2027-01-03T${hm}:00Z`)

test('arrivalBuckets: 15-minute buckets from first to last arrival, empty ones in between', () => {
  expect(arrivalBuckets(['2027-01-03T10:01:00Z', '2027-01-03T10:14:59Z', '2027-01-03T10:46:00Z'])).toEqual([
    { start: utc('10:00'), count: 2 },
    { start: utc('10:15'), count: 0 },
    { start: utc('10:30'), count: 0 },
    { start: utc('10:45'), count: 1 },
  ])
})

test('arrivalBuckets: no valid times gives no buckets', () => {
  expect(arrivalBuckets(['', 'x'])).toEqual([])
})

test('noShows: named tickets that never checked in, by ticket number', () => {
  const t = (ticket: string, name: string, checkedInAt = '') => ({ ticket, name, checkedInAt })
  expect(noShows([t('0003', 'C'), t('0001', 'A'), t('0002', ''), t('0004', 'D', '2027-01-03T10:00:00Z')]).map((x) => x.ticket)).toEqual([
    '0001',
    '0003',
  ])
})

test('pickableEvents: only open events, plus the one on screen even if closed', () => {
  const ev = (name: string, status: 'open' | 'closed') => ({ name, status })
  const list = [ev('Gala', 'open'), ev('Camp', 'closed'), ev('Retreat', 'open')]
  expect(pickableEvents(list, 'Gala')).toEqual(['Gala', 'Retreat'])
  expect(pickableEvents(list, 'Camp')).toEqual(['Gala', 'Camp', 'Retreat'])
})

test('the same person typed with different capitals or spaces is one row', () => {
  expect(mergeStaff([{ name: 'Luwi', count: 15 }, { name: 'Rose', count: 11 }, { name: 'luwi ', count: 6 }, { name: 'ryu', count: 2 }]))
    .toEqual([{ name: 'Luwi', count: 21 }, { name: 'Rose', count: 11 }, { name: 'ryu', count: 2 }])
})

describe('categories', () => {
  const cats = [
    { name: 'Adults', letter: 'A', from: '0001', to: '1000' },
    { name: 'Kids', letter: 'K', from: '0001', to: '0300' },
  ]
  const t = (ticket: string, checkedInAt = '') => ({ ticket, name: '', info: '', checkedInAt })
  test('search matches the ticket case-insensitively', () => expect(matchTicket(t('K0012'), 'k00', 'all')).toBe(true))
  test('letter filter keeps one category', () => {
    expect(matchTicket(t('A0012'), '', 'all', 'K')).toBe(false)
    expect(matchTicket(t('K0012'), '', 'all', 'K')).toBe(true)
  })
  test('categoryCounts per category, in order', () =>
    expect(categoryCounts(cats, [t('A0001', 'x'), t('K0001')])).toEqual([
      { name: 'Adults', letter: 'A', total: 1, here: 1 },
      { name: 'Kids', letter: 'K', total: 1, here: 0 },
    ]))
})

test('noShows orders lettered tickets by category, then number', () => {
  const t = (ticket: string) => ({ ticket, name: 'X', info: '', checkedInAt: '' })
  expect(noShows([t('A10000'), t('K0001'), t('A9999')]).map((x) => x.ticket)).toEqual(['A9999', 'A10000', 'K0001'])
})

test('searching a lettered ticket as written (K57) finds K0057', () => {
  const k = { ticket: 'K0057', name: '', info: '', checkedInAt: '' }
  expect(matchTicket(k, 'K57', 'all')).toBe(true)
  expect(matchTicket(k, 'k57', 'all')).toBe(true)
  expect(matchTicket(k, 'K58', 'all')).toBe(false)
})

test('arrivalSlots: 15 minutes for an evening, bigger slots for a long stretch, never more than 48 bars', () => {
  expect(arrivalSlots(['2027-01-03T10:01:00Z', '2027-01-03T10:46:00Z']).minutes).toBe(15)
  const days = arrivalSlots(['2027-01-01T01:00:00Z', '2027-01-03T11:30:00Z'])
  expect(days.buckets.length).toBeLessThanOrEqual(48)
  expect(days.minutes).toBe(120)
  expect(days.buckets.reduce((n, b) => n + b.count, 0)).toBe(2)
})

test('checkInLabel uses the first name, else the ticket', () => {
  expect(checkInLabel({ ticket: '042', name: '  Daniel Mensah ' })).toBe('Check in Daniel')
  expect(checkInLabel({ ticket: '207', name: ' ' })).toBe('Check in 207')
})
