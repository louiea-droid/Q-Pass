import { beforeEach, expect, test, vi } from 'vitest'

const calls: string[] = []
let saved: unknown = null
vi.mock('@/lib/guard', () => ({ requireStaff: async () => ({ name: 'Ana', role: 'admin' }) }))
vi.mock('@/lib/store', () => ({
  removeTickets: vi.fn(async () => {
    calls.push('removeTickets')
    throw new Error('0999 is given or checked in.')
  }),
  addTickets: vi.fn(async () => (calls.push('addTickets'), '1010')),
  setColumns: vi.fn(async () => void calls.push('setColumns')),
  updateEvent: vi.fn(async () => void calls.push('updateEvent')),
  changeCategories: vi.fn(async (_e: string, changes: { letter: string }[]) => {
    calls.push('changeCategories')
    if (changes.some((c) => c.letter === 'X')) throw new Error('Can’t remove from Kids: K0200 given or checked in.')
  }),
  setTables: vi.fn(async (_e: string, tables: unknown) => {
    calls.push('setTables')
    saved = tables
  }),
  seatGuests: vi.fn(async () => void calls.push('seatGuests')),
  setRoom: vi.fn(async () => void calls.push('setRoom')),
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

test('an event that already has a Table column can still save', async () => {
  const { updateEventAction } = await import('./actions')
  const { getEvent } = await import('@/lib/store')
  vi.mocked(getEvent).mockResolvedValueOnce({ name: 'Feast', status: 'open', categories: [], columns: [{ id: 'c1', name: 'Table' }] } as never)
  const r = await updateEventAction('Feast', { date: '2027-01-01', columns: [{ id: 'c1', name: 'Table' }] })
  expect(r.error).toBeUndefined()
})

test('ticket type changes save first; if refused, nothing else is saved', async () => {
  const { updateEventAction } = await import('./actions')
  expect((await updateEventAction('Feast', { venue: 'Hall', columns: [] }, 0, { changes: [{ letter: 'K', change: 5 }] })).error).toBeUndefined()
  expect(calls).toEqual(['changeCategories', 'setColumns', 'updateEvent'])
  calls.length = 0
  const r = await updateEventAction('Feast', { venue: 'Hall' }, 0, { changes: [{ letter: 'X', change: -1 }] })
  expect(r.error).toBe('Can’t remove from Kids: K0200 given or checked in.')
  expect(calls).toEqual(['changeCategories'])
})

test('ticket types can’t be changed on a closed event', async () => {
  const { updateEventAction } = await import('./actions')
  const r = await updateEventAction('Closed Gala', {}, 0, { changes: [{ letter: 'K', change: 5 }] })
  expect(r.error).toBe('This event is closed. Reopen it on the Events page to make changes.')
  expect(calls).toEqual([])
})

test('saveTablesAction refuses a list that isn’t a list of plain objects, and passes on only the table fields', async () => {
  const { saveTablesAction } = await import('./actions')
  const oops = 'Something went wrong. Reload the page and try again.'
  expect((await saveTablesAction('Feast', 'x' as never)).error).toBe(oops)
  expect((await saveTablesAction('Feast', [null] as never)).error).toBe(oops)
  expect((await saveTablesAction('Feast', [[1]] as never)).error).toBe(oops)
  expect(calls).toEqual([])
  const table = { id: 't1', name: '1', shape: 'long' as const, seats: 10, x: 0.5, y: 0.5, angle: 90 as const }
  expect((await saveTablesAction('Closed Gala', [{ ...table, sneaky: true } as never])).error).toBeUndefined()
  expect(calls).toEqual(['setTables'])
  expect(saved).toEqual([table])
})

test('seatGuestAction refuses a table id that isn’t text, and works on a closed event', async () => {
  const { seatGuestAction } = await import('./actions')
  expect((await seatGuestAction('Feast', ['0001'], 5 as never)).error).toBe('Something went wrong. Reload the page and try again.')
  expect(calls).toEqual([])
  expect((await seatGuestAction('Closed Gala', ['0001', '0002'], 't1')).error).toBeUndefined()
  expect(calls).toEqual(['seatGuests'])
})

test('saveRoomAction saves a room size and refuses one that is not two numbers', async () => {
  const { saveRoomAction } = await import('./actions')
  for (const bad of [null, 'big', { w: 2 }, { w: 'x', h: 1 }, [2, 1]])
    expect((await saveRoomAction('Feast', bad as never)).error).toBe('Something went wrong. Reload the page and try again.')
  expect(calls).toEqual([])
  expect((await saveRoomAction('Closed Gala', { w: 2, h: 1 })).error).toBeUndefined()
  expect(calls).toEqual(['setRoom'])
})

test('seatGuestAction refuses a ticket list that is empty, too long or not text', async () => {
  const { seatGuestAction } = await import('./actions')
  for (const bad of [[], '0001', [1], Array.from({ length: 51 }, (_, i) => String(i))])
    expect((await seatGuestAction('Feast', bad as never, 't1')).error).toBe('Something went wrong. Reload the page and try again.')
  expect(calls).toEqual([])
})
