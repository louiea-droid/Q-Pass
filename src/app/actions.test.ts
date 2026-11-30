import { beforeEach, expect, test, vi } from 'vitest'

const calls: string[] = []
vi.mock('@/lib/guard', () => ({ requireStaff: async () => ({ name: 'Ana', role: 'admin' }) }))
vi.mock('@/lib/store', () => ({
  removeTickets: vi.fn(async () => {
    calls.push('removeTickets')
    throw new Error('0999 is given or checked in.')
  }),
  addTickets: vi.fn(async () => (calls.push('addTickets'), '1010')),
  setColumns: vi.fn(async () => void calls.push('setColumns')),
  updateEvent: vi.fn(async () => void calls.push('updateEvent')),
  getEvent: vi.fn(async (name: string) => ({ name, status: name === 'Closed Gala' ? 'closed' : 'open', categories: [], columns: [] })),
}))

beforeEach(() => {
  calls.length = 0
})

test('a ticket change that fails leaves the columns as they were', async () => {
  const { updateEventAction } = await import('./actions')
  const r = await updateEventAction('Feast', { columns: [{ id: 'c1', name: 'Phone' }] }, -5)
  expect(r.error).toBe('0999 is given or checked in.')
  expect(calls).toEqual(['removeTickets'])
})

test('a bad column name stops the save before tickets change', async () => {
  const { updateEventAction } = await import('./actions')
  const r = await updateEventAction('Feast', { columns: [{ id: 'c1', name: 'Address' }] }, 5)
  expect(r.error).toBe('Address is already a column.')
  expect(calls).toEqual([])
})

test('extra values that are not text are refused', async () => {
  const { updateTicketAction } = await import('./actions')
  const r = await updateTicketAction('Feast', '0001', { extra: { c1: 5 as unknown as string } })
  expect(r.error).toBe('Column values must be text.')
})

test('guest columns can’t be changed on a closed event (removing one would delete guests’ values)', async () => {
  const { updateEventAction } = await import('./actions')
  const r = await updateEventAction('Closed Gala', { columns: [] })
  expect(r.error).toBe('This event is closed. Reopen it on the Events page to make changes.')
  expect(calls).toEqual([])
})
