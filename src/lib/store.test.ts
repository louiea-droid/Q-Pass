import { beforeEach, expect, test, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const checkIn = vi.fn()
const listByName = vi.fn()
vi.mock('./store-supabase', () => ({ checkIn: (a: unknown) => checkIn(a), listByName: (e: string, n: string) => listByName(e, n) }))

const args = { payload: null, event: 'Feast', ticket: '0001', staff: { name: 'Ana', role: 'scanner' as const }, method: 'manual' as const }

beforeEach(() => {
  checkIn.mockReset()
  listByName.mockReset()
})

test('when check_in already counted the family, no second lookup', async () => {
  checkIn.mockResolvedValue({ result: 'checked_in', name: 'Cruz', message: '', group: { total: 3, here: 2 }, eventCheckedIn: 9 })
  const { checkIn: scan } = await import('./store')
  expect((await scan(args)).group).toEqual({ total: 3, here: 2 })
  expect(listByName).not.toHaveBeenCalled()
})

test('before the schema update (no counts from check_in), the family is looked up as before', async () => {
  checkIn.mockResolvedValue({ result: 'checked_in', name: 'Cruz', message: '' })
  listByName.mockResolvedValue([
    { ticket: '0001', name: 'Cruz', checkedInAt: 'x' },
    { ticket: '0002', name: 'cruz', checkedInAt: '' },
  ])
  const { checkIn: scan } = await import('./store')
  expect((await scan(args)).group).toEqual({ total: 2, here: 1 })
})
