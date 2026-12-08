import { describe, expect, test } from 'vitest'
import { typeChangesProblem, dropTicketDash, categoryOf, categoryProblem, eventTicketCount, ticketLabel, ticketLetter, typedTicketInput, typedTicketProblem, compareTickets, followsTicket } from './categories'
import type { EventInfo } from './types'

const ev = {
  categories: [
    { name: 'Adults', letter: 'A', from: '0001', to: '1000' },
    { name: 'Kids', letter: 'K', from: '0001', to: '0300' },
  ],
}
const plain = { categories: [] }

test('ticketLetter', () => {
  expect(ticketLetter('K0001')).toBe('K')
  expect(ticketLetter('0001')).toBe('')
})
test('categoryOf finds the ticket’s category', () => expect(categoryOf(ev, 'K0005')?.name).toBe('Kids'))
test('ticketLabel adds the category name', () => {
  expect(ticketLabel(ev, 'K0012')).toBe('K0012 · Kids')
  expect(ticketLabel(plain, '0012')).toBe('0012')
})
test('eventTicketCount sums categories, or uses the plain range', () => {
  expect(eventTicketCount({ ...ev, ticketFrom: '0001', ticketTo: '1000' } as unknown as EventInfo)).toBe(1300)
  expect(eventTicketCount({ ...plain, ticketFrom: '0001', ticketTo: '1000' } as unknown as EventInfo)).toBe(1000)
})
test('typedTicketProblem asks for the letter on events with categories', () => {
  expect(typedTicketProblem(ev, '0057')).toBe('Add the letter: A57 or K57')
  expect(typedTicketProblem(ev, 'K0057')).toBeNull()
  expect(typedTicketProblem(plain, '0057')).toBeNull()
})
test('categoryProblem', () => {
  expect(categoryProblem(ev.categories, { name: 'Kids 2', letter: 'K', from: '0001', to: '0010' })).toBe('Letter K is already used.')
  expect(categoryProblem([], { name: '', letter: 'A', from: '0001', to: '0010' })).toBe('Give the ticket type a name.')
  expect(categoryProblem([], { name: 'Adults', letter: '1', from: '0001', to: '0010' })).toBe('The letter must be one letter, A to Z.')
  expect(categoryProblem([], { name: 'Adults', letter: 'A', from: '0010', to: '0001' })).toBe('The first ticket must come before the last.')
  expect(categoryProblem([], { name: 'Adults', letter: 'A', from: 'x', to: '0010' })).toBe('Use whole numbers, up to 9 digits.')
  expect(categoryProblem([], { name: 'Adults', letter: 'A', from: '0000', to: '0010' })).toBeNull()
  expect(categoryProblem([], { name: 'Adults', letter: 'A', from: '1', to: '1234567890' })).toBe('Use whole numbers, up to 9 digits.')
  expect(categoryProblem([], { name: 'Adults', letter: 'A', from: '1', to: '20000' })).toBe('A ticket type can have up to 10,000 tickets.')
  expect(categoryProblem([], { name: 'Adults', letter: 'A', from: '0001', to: '1000' })).toBeNull()
})

test('typedTicketInput keeps digits, and one of the event’s letters right before them', () => {
  expect(typedTicketInput('Ticket 0057', [])).toBe('0057')
  expect(typedTicketInput('k57', ['A', 'K'])).toBe('K57')
  expect(typedTicketInput('k 57', ['A', 'K'])).toBe('K57')
  expect(typedTicketInput('K0057', ['A', 'K'])).toBe('K0057')
  expect(typedTicketInput('Ticket 0057', ['A', 'K'])).toBe('0057')
  expect(typedTicketInput('k', ['A', 'K'])).toBe('K')
  expect(typedTicketInput('k57', [])).toBe('57')
  expect(typedTicketInput('Ticket 0057', ['T'])).toBe('0057')
  expect(typedTicketInput('No. 57', ['O'])).toBe('57')
  expect(typedTicketInput('Ticket T57', ['T'])).toBe('T57')
})

test('compareTickets sorts by letter, then by number (A9999 before A10000)', () =>
  expect(['K0002', 'A10000', '0010', 'A9999', 'K0001', '0002'].sort(compareTickets)).toEqual(['0002', '0010', 'A9999', 'A10000', 'K0001', 'K0002']))
test('followsTicket: the next number in the same category', () => {
  expect(followsTicket('K0011', 'K0010')).toBe(true)
  expect(followsTicket('A0011', 'K0010')).toBe(false)
  expect(followsTicket('0011', '0010')).toBe(true)
  expect(followsTicket('10000', '9999')).toBe(true)
})

test('dropTicketDash drops the dash after a ticket letter as it is typed', () => {
  expect(dropTicketDash('K-')).toBe('K')
  expect(dropTicketDash('k-57')).toBe('k57')
  expect(dropTicketDash('A-12, k-5 K-10-K-14')).toBe('A12, k5 K10-K14')
  expect(dropTicketDash('10-14')).toBe('10-14')
  expect(dropTicketDash('Mary-Ann')).toBe('Mary-Ann')
})

test('typedTicketInput keeps the letter when a dash follows it', () => {
  expect(typedTicketInput('k-', ['A', 'K'])).toBe('K')
  expect(typedTicketInput('K-57', ['A', 'K'])).toBe('K57')
})

describe('typeChangesProblem', () => {
  const cats = [
    { name: 'Adults', letter: 'A', from: '0001', to: '1000' },
    { name: 'Kids', letter: 'K', from: '0001', to: '0200' },
  ]
  test('fine: rename, add, remove, and a new type', () => {
    expect(typeChangesProblem(cats, [{ letter: 'K', name: 'Children', change: 100 }, { letter: 'A', change: -50 }])).toBeNull()
    expect(typeChangesProblem(cats, [], { name: 'Seniors', letter: 'S', from: '0001', to: '0050' })).toBeNull()
  })
  test('a blank or long name', () => {
    expect(typeChangesProblem(cats, [{ letter: 'K', name: '  ' }])).toBe('Give the ticket type a name.')
    expect(typeChangesProblem(cats, [{ letter: 'K', name: 'x'.repeat(21) }])).toBe('Keep the ticket type name to 20 characters.')
  })
  test('removing every ticket of a type', () =>
    expect(typeChangesProblem(cats, [{ letter: 'K', change: -200 }])).toBe('Kids has 200 tickets; keep at least one.'))
  test('going past the event limit', () =>
    expect(typeChangesProblem(cats, [{ letter: 'A', change: 9000 }])).toBe('An event can have up to 10,000 tickets. This would make 10,200.'))
  test('a type that isn’t there, or a count that isn’t whole', () => {
    expect(typeChangesProblem(cats, [{ letter: 'Z', change: 1 }])).toBe('Ticket type Z isn’t on this event. Reload the page.')
    expect(typeChangesProblem(cats, [{ letter: 'K', change: 1.5 }])).toBe('Type how many tickets, like 50.')
  })
  test('deleting a type, and keeping at least one', () => {
    expect(typeChangesProblem(cats, [{ letter: 'K', delete: true }])).toBeNull()
    expect(typeChangesProblem(cats, [{ letter: 'K', delete: true }, { letter: 'A', delete: true }])).toBe('Keep at least one ticket type.')
    expect(typeChangesProblem(cats, [{ letter: 'K', delete: true }, { letter: 'A', delete: true }], { name: 'Seniors', letter: 'S', from: '0001', to: '0050' })).toBeNull()
  })
  test('a deleted type’s letter can be used by a new type in the same save', () =>
    expect(typeChangesProblem(cats, [{ letter: 'K', delete: true }], { name: 'Teens', letter: 'K', from: '0001', to: '0040' })).toBeNull())
  test('a new type is checked like any other', () =>
    expect(typeChangesProblem(cats, [], { name: 'Kids 2', letter: 'K', from: '0001', to: '0010' })).toBe('Letter K is already used.'))
})
