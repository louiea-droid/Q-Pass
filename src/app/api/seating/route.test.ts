import { beforeEach, expect, test, vi } from 'vitest'

const getEvent = vi.fn()
const listTickets = vi.fn()
const staff = vi.fn()
vi.mock('@/lib/store', () => ({ getEvent: (n: string) => getEvent(n), listTickets: (n: string) => listTickets(n) }))
vi.mock('@/lib/guard', () => ({ currentStaff: () => staff() }))

const req = () => new Request('http://x/api/seating?event=Feast')
const tables = [{ id: 't1', name: 'Table 1', shape: 'round', seats: 8, x: 0.5, y: 0.5 }]

beforeEach(() => {
  getEvent.mockReset()
  listTickets.mockReset()
  staff.mockReset()
  staff.mockResolvedValue({ name: 'Maria', role: 'scanner' })
})

test('a signed-in scanner gets tables and guest names only: no ticket numbers, info or notes', async () => {
  getEvent.mockResolvedValue({ name: 'Feast', tables })
  listTickets.mockResolvedValue([
    { ticket: '0001', name: 'Ann', info: 'allergy', notes: 'vip', tableId: 't1' },
    { ticket: '0002', name: '', info: 'x', tableId: '' },
  ])
  const { GET } = await import('./route')
  const res = await GET(req())
  expect(res.status).toBe(200)
  const body = await res.json()
  expect(body).toEqual({ tables, guests: [{ ticket: '', name: 'Ann', tableId: 't1' }] })
})

test('signed out gets 401 and no store lookup', async () => {
  staff.mockResolvedValue(null)
  const { GET } = await import('./route')
  const res = await GET(req())
  expect(res.status).toBe(401)
  expect(await res.json()).toEqual({ error: 'Sign in first' })
  expect(getEvent).not.toHaveBeenCalled()
  expect(listTickets).not.toHaveBeenCalled()
})

test('an unknown event gives 404', async () => {
  getEvent.mockResolvedValue(null)
  listTickets.mockResolvedValue([])
  const { GET } = await import('./route')
  const res = await GET(req())
  expect(res.status).toBe(404)
  expect(await res.json()).toEqual({ error: 'Event not found' })
})

test('a store that throws gives 503', async () => {
  getEvent.mockRejectedValue(new Error('db down'))
  listTickets.mockResolvedValue([])
  const { GET } = await import('./route')
  const res = await GET(req())
  expect(res.status).toBe(503)
  expect(await res.json()).toEqual({ error: 'db down' })
})
