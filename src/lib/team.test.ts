import { expect, test, vi } from 'vitest'
import { cachedRemovals, isRemoved, personKey, withoutRemoved } from './team'

test('people are matched by name, ignoring capitals and spacing', () => {
  expect(personKey('  Maria   Santos ')).toBe('maria santos')
  expect(personKey('MARIA SANTOS')).toBe('maria santos')
})

test('removed people are signed out if their session started before the removal', () => {
  const removed = new Map([['maria', 5_000]])
  expect(isRemoved({ name: 'Maria', role: 'scanner', signedInAt: 4_000 }, removed)).toBe(true)
  expect(isRemoved({ name: 'maria', role: 'admin', signedInAt: 6_000 }, removed)).toBe(false) // signed in again after
  expect(isRemoved({ name: 'Ana', role: 'scanner', signedInAt: 1 }, removed)).toBe(false)
  expect(isRemoved({ name: 'Maria', role: 'admin', owner: true, signedInAt: 1 }, removed)).toBe(false) // the super admin stays
})

test('the Desk list drops removed people', () =>
  expect(withoutRemoved([{ name: 'Maria', count: 3 }, { name: 'Ana', count: 2 }], new Map([['maria', 1]]))).toEqual([{ name: 'Ana', count: 2 }]))

test('the removed list is fetched at most once a minute, and a failed fetch keeps the last one', async () => {
  let now = 0
  const fetch = vi.fn(async () => new Map([['maria', 1]]))
  const get = cachedRemovals(fetch, 60_000, () => now)
  await get()
  await get()
  expect(fetch).toHaveBeenCalledTimes(1)
  now = 60_001
  fetch.mockRejectedValueOnce(new Error('down'))
  expect((await get()).get('maria')).toBe(1)
  expect(fetch).toHaveBeenCalledTimes(2)
})

test('the removed list can be refreshed at once (after removing someone on this server)', async () => {
  const fetch = vi.fn(async () => new Map<string, number>())
  const get = cachedRemovals(fetch, 60_000, () => 0)
  await get()
  get.clear()
  await get()
  expect(fetch).toHaveBeenCalledTimes(2)
})

test('an expired list is still answered at once, and refreshed in the background (a scan never waits on it)', async () => {
  let now = 0
  const fetch = vi.fn(async () => new Map([['maria', 1]]))
  const get = cachedRemovals(fetch, 60_000, () => now)
  await get()
  now = 60_001
  fetch.mockImplementationOnce(() => new Promise(() => {})) // a refresh that never comes back
  expect((await get()).get('maria')).toBe(1)
  expect(fetch).toHaveBeenCalledTimes(2)
})
