import { beforeEach, expect, test, vi } from 'vitest'

const checkIn = vi.fn()
const getEvent = vi.fn()
vi.mock('@/lib/store', () => ({ checkIn: (a: unknown) => checkIn(a), getEvent: (n: string) => getEvent(n) }))
vi.mock('@/lib/guard', () => ({ currentStaff: async () => ({ name: 'Maria', role: 'scanner' }) }))

const event = (categories: { name: string; letter: string; from: string; to: string }[]) => ({
  name: 'Feast', date: '', venue: '', details: '', ticketFrom: '0001', ticketTo: '1000', status: 'open', categories,
})
const typed = (value: string) =>
  new Request('http://x/api/scan', { method: 'POST', body: JSON.stringify({ event: 'Feast', value, method: 'manual' }) })

beforeEach(() => {
  checkIn.mockReset()
  getEvent.mockReset()
})

test('a typed number on a plain event goes straight to the check-in, with no extra event lookup', async () => {
  checkIn.mockResolvedValue({ result: 'checked_in', ticket: '0057', message: 'Ann' })
  const { POST } = await import('./route')
  const r = await (await POST(typed('57'))).json()
  expect(r.result).toBe('checked_in')
  expect(getEvent).not.toHaveBeenCalled()
})

test('a bare number on an event with categories that isn’t found asks for the letter', async () => {
  checkIn.mockResolvedValue({ result: 'not_found', message: 'Ticket not found for this event' })
  getEvent.mockResolvedValue(event([{ name: 'Adults', letter: 'A', from: '0001', to: '1000' }, { name: 'Kids', letter: 'K', from: '0001', to: '0300' }]))
  const { POST } = await import('./route')
  const r = await (await POST(typed('57'))).json()
  expect(r).toMatchObject({ result: 'not_found', message: 'Add the letter: A57 or K57' })
})

test('a lettered ticket that isn’t found keeps the usual message, with no event lookup', async () => {
  checkIn.mockResolvedValue({ result: 'not_found', message: 'Ticket not found for this event' })
  const { POST } = await import('./route')
  const r = await (await POST(typed('K999'))).json()
  expect(r.message).toBe('Ticket not found for this event')
  expect(getEvent).not.toHaveBeenCalled()
})

test('asking for the letter also sends the event’s letters, so a phone loaded before the split can take them', async () => {
  checkIn.mockResolvedValue({ result: 'not_found', message: 'Ticket not found for this event' })
  getEvent.mockResolvedValue(event([{ name: 'Adults', letter: 'A', from: '0001', to: '1000' }, { name: 'Kids', letter: 'K', from: '0001', to: '0300' }]))
  const { POST } = await import('./route')
  const r = await (await POST(typed('57'))).json()
  expect(r.letters).toEqual(['A', 'K'])
})
