import { describe, expect, test } from 'vitest'
import { isValidEventName, makePayload, normalizeTicket, parsePayload, ticketRange } from './qr'

describe('normalizeTicket', () => {
  test('pads numbers Sheets stored without zeros', () => expect(normalizeTicket(1)).toBe('0001'))
  test('pads typed short numbers', () => expect(normalizeTicket('57')).toBe('0057'))
  test('keeps 4-digit tickets', () => {
    expect(normalizeTicket('0001')).toBe('0001')
    expect(normalizeTicket('1000')).toBe('1000')
  })
  test('takes longer numbers, one way of writing each', () => {
    expect(normalizeTicket('12345')).toBe('12345')
    expect(normalizeTicket('012345')).toBe('12345')
    expect(normalizeTicket('00057')).toBe('0057')
    expect(normalizeTicket('999999999')).toBe('999999999')
  })
  test('rejects non-digits, too long, empty', () => {
    expect(normalizeTicket('abc')).toBeNull()
    expect(normalizeTicket('1234567890')).toBeNull()
    expect(normalizeTicket('1.5')).toBeNull()
    expect(normalizeTicket('')).toBeNull()
  })
})

describe('parsePayload', () => {
  test('splits event and ticket', () =>
    expect(parsePayload('TAC Thanksgiving 2026-0001')).toEqual({ event: 'TAC Thanksgiving 2026', ticket: '0001' }))
  test('event names containing a dash split on the last dash', () =>
    expect(parsePayload('Youth-Night 2026-0042')).toEqual({ event: 'Youth-Night 2026', ticket: '0042' }))
  test('non-ticket QR codes are rejected', () => {
    expect(parsePayload('https://example.com')).toBeNull()
    expect(parsePayload('0001')).toBeNull()
  })
  test('round-trips makePayload', () =>
    expect(parsePayload(makePayload('TAC Gala', '0007'))).toEqual({ event: 'TAC Gala', ticket: '0007' }))
  test('reads 5+ digit tickets', () => {
    expect(parsePayload('TAC Gala-12345')).toEqual({ event: 'TAC Gala', ticket: '12345' })
    expect(parsePayload('TAC Gala-1234567890')).toBeNull()
  })
})

describe('isValidEventName', () => {
  test('accepts a normal name', () => expect(isValidEventName('TAC Thanksgiving 2026')).toBe(true))
  test('rejects empty, reserved tab names, too long, bad characters', () => {
    expect(isValidEventName('')).toBe(false)
    expect(isValidEventName('Log')).toBe(false)
    expect(isValidEventName('staff')).toBe(false)
    expect(isValidEventName('a'.repeat(41))).toBe(false)
    expect(isValidEventName('Gala/2026')).toBe(false)
  })
})

test('ticketRange lists every padded number inclusive', () =>
  expect(ticketRange('0000', '0003')).toEqual(['0000', '0001', '0002', '0003']))

describe('category tickets', () => {
  test('normalizeTicket turns typed letter forms into A0057 style', () => {
    expect(normalizeTicket('K57')).toBe('K0057')
    expect(normalizeTicket('k 57')).toBe('K0057')
    expect(normalizeTicket('k-0057')).toBe('K0057')
  })
  test('normalizeTicket rejects two letters or too many digits', () => {
    expect(normalizeTicket('KK57')).toBeNull()
    expect(normalizeTicket('K1234567890')).toBeNull()
  })
  test('parsePayload reads a category ticket', () =>
    expect(parsePayload('TAC 50th Thanksgiving 2027-K0001')).toEqual({ event: 'TAC 50th Thanksgiving 2027', ticket: 'K0001' }))
  test('parsePayload: an event name ending in a dash and a letter reads one way only', () => {
    expect(parsePayload('Fest-B-0001')).toEqual({ event: 'Fest-B', ticket: '0001' })
    expect(parsePayload('Fest-B0001')).toEqual({ event: 'Fest', ticket: 'B0001' })
  })
  test('ticketRange with a letter', () => expect(ticketRange('0001', '0002', 'K')).toEqual(['K0001', 'K0002']))
})

test('parsePayload still reads QR codes printed with the old dash (Feast-K-0001) when scanning that event', () => {
  expect(parsePayload('Feast-K-0001', 'Feast')).toMatchObject({ event: 'Feast', ticket: 'K0001' })
  // At event "Fest-B" the same shape is that event's plain ticket.
  expect(parsePayload('Fest-B-0001', 'Fest-B')).toEqual({ event: 'Fest-B', ticket: '0001' })
})

test('parsePayload marks a code read the old dashed way', () => {
  expect(parsePayload('Feast-K-0001', 'Feast')).toEqual({ event: 'Feast', ticket: 'K0001', oldDash: true })
  expect(parsePayload('Feast-K0001', 'Feast')).toEqual({ event: 'Feast', ticket: 'K0001' })
})
