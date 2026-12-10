import { expect, test } from 'vitest'
import { displayStep, numbered, onScreen, reelParts, screenName } from './raffle'
import type { RaffleWinner } from './types'

const w = (o: Partial<RaffleWinner>): RaffleWinner => ({ id: 1, ticket: '0057', name: 'Maria Santos', showName: true, removed: false, drawnAt: '', ...o })

test('the screen shows the newest winner that was not removed', () => {
  expect(onScreen([w({ id: 3, removed: true }), w({ id: 2 }), w({ id: 1 })])?.id).toBe(2)
  expect(onScreen([w({ removed: true })])).toBeUndefined()
  expect(onScreen([])).toBeUndefined()
})

test('draws are numbered oldest first, skipping removed winners', () => {
  expect(numbered([w({ id: 4 }), w({ id: 3, removed: true }), w({ id: 2 }), w({ id: 1 })]).map((x) => [x.id, x.n])).toEqual([[4, 3], [2, 2], [1, 1]])
  expect(numbered([])).toEqual([])
})

test('opening or reloading the display never spins an old draw', () => {
  expect(displayStep(undefined, w({ id: 5 }))).toBe('show')
  expect(displayStep(undefined, undefined)).toBe('idle')
})

test('a new draw spins; nothing new stays put', () => {
  expect(displayStep(null, w({ id: 1 }))).toBe('spin')
  expect(displayStep(4, w({ id: 5 }))).toBe('spin')
  expect(displayStep(5, w({ id: 5 }))).toBe('stay')
  expect(displayStep(null, undefined)).toBe('stay')
})

test('an undone or removed winner leaves the screen instead of showing an older one again', () => {
  expect(displayStep(5, w({ id: 4 }))).toBe('idle')
  expect(displayStep(5, undefined)).toBe('idle')
})

test('the name shows only when asked for and known', () => {
  expect(screenName(w({}))).toBe('Maria Santos')
  expect(screenName(w({ showName: false }))).toBe('Ticket 0057')
  expect(screenName(w({ name: '' }))).toBe('Ticket 0057')
})

test('only the digits spin; a category letter stays put', () => {
  expect(reelParts('0057')).toEqual({ letter: '', digits: [0, 0, 5, 7] })
  expect(reelParts('A0057')).toEqual({ letter: 'A', digits: [0, 0, 5, 7] })
  expect(reelParts('K12345')).toEqual({ letter: 'K', digits: [1, 2, 3, 4, 5] })
})
