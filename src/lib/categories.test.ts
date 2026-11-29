import { expect, test } from 'vitest'
import { categoryOf, categoryProblem, eventTicketCount, ticketLabel, ticketLetter, typedTicketInput, typedTicketProblem, compareTickets, followsTicket } from './categories'
import type { EventInfo } from './types'

const ev = {
  categories: [
    { name: 'Adults', letter: 'A', from: '0001', to: '1000' },
    { name: 'Kids', letter: 'K', from: '0001', to: '0300' },
  ],
}
const plain = { categories: [] }

test('ticketLetter', () => {
  expect(ticketLetter('K-0001')).toBe('K')
  expect(ticketLetter('0001')).toBe('')
})
test('categoryOf finds the ticket’s category', () => expect(categoryOf(ev, 'K-0005')?.name).toBe('Kids'))
test('ticketLabel adds the category name', () => {
  expect(ticketLabel(ev, 'K-0012')).toBe('K-0012 · Kids')
  expect(ticketLabel(plain, '0012')).toBe('0012')
})
test('eventTicketCount sums categories, or uses the plain range', () => {
  expect(eventTicketCount({ ...ev, ticketFrom: '0001', ticketTo: '1000' } as unknown as EventInfo)).toBe(1300)
  expect(eventTicketCount({ ...plain, ticketFrom: '0001', ticketTo: '1000' } as unknown as EventInfo)).toBe(1000)
})
test('typedTicketProblem asks for the letter on events with categories', () => {
  expect(typedTicketProblem(ev, '0057')).toBe('Add the letter: A-57 or K-57')
  expect(typedTicketProblem(ev, 'K-0057')).toBeNull()
  expect(typedTicketProblem(plain, '0057')).toBeNull()
})
test('categoryProblem', () => {
  expect(categoryProblem(ev.categories, { name: 'Kids 2', letter: 'K', from: '0001', to: '0010' })).toBe('Letter K is already used.')
  expect(categoryProblem([], { name: '', letter: 'A', from: '0001', to: '0010' })).toBe('Give the category a name.')
  expect(categoryProblem([], { name: 'Adults', letter: '1', from: '0001', to: '0010' })).toBe('The letter must be one letter, A to Z.')
  expect(categoryProblem([], { name: 'Adults', letter: 'A', from: '0010', to: '0001' })).toBe('The first ticket must come before the last.')
  expect(categoryProblem([], { name: 'Adults', letter: 'A', from: 'x', to: '0010' })).toBe('Use whole numbers, up to 9 digits.')
  expect(categoryProblem([], { name: 'Adults', letter: 'A', from: '0000', to: '0010' })).toBeNull()
  expect(categoryProblem([], { name: 'Adults', letter: 'A', from: '1', to: '1234567890' })).toBe('Use whole numbers, up to 9 digits.')
  expect(categoryProblem([], { name: 'Adults', letter: 'A', from: '1', to: '20000' })).toBe('A category can have up to 10,000 tickets.')
  expect(categoryProblem([], { name: 'Adults', letter: 'A', from: '0001', to: '1000' })).toBeNull()
})

test('typedTicketInput keeps digits, and one of the event’s letters right before them', () => {
  expect(typedTicketInput('Ticket 0057', [])).toBe('0057')
  expect(typedTicketInput('k57', ['A', 'K'])).toBe('K57')
  expect(typedTicketInput('k 57', ['A', 'K'])).toBe('K57')
  expect(typedTicketInput('K-0057', ['A', 'K'])).toBe('K0057')
  expect(typedTicketInput('Ticket 0057', ['A', 'K'])).toBe('0057')
  expect(typedTicketInput('k', ['A', 'K'])).toBe('K')
  expect(typedTicketInput('k57', [])).toBe('57')
  expect(typedTicketInput('Ticket 0057', ['T'])).toBe('0057')
  expect(typedTicketInput('No. 57', ['O'])).toBe('57')
  expect(typedTicketInput('Ticket T57', ['T'])).toBe('T57')
})

test('compareTickets sorts by letter, then by number (A-9999 before A-10000)', () =>
  expect(['K-0002', 'A-10000', '0010', 'A-9999', 'K-0001', '0002'].sort(compareTickets)).toEqual(['0002', '0010', 'A-9999', 'A-10000', 'K-0001', 'K-0002']))
test('followsTicket: the next number in the same category', () => {
  expect(followsTicket('K-0011', 'K-0010')).toBe(true)
  expect(followsTicket('A-0011', 'K-0010')).toBe(false)
  expect(followsTicket('0011', '0010')).toBe(true)
  expect(followsTicket('10000', '9999')).toBe(true)
})
