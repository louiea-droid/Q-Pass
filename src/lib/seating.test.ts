import { expect, test } from 'vitest'
import { arrivedByTable, cleanTables, nextShrink, roomOf, findTable, guestMatches, matchesTable, nextAngle, nextTableId, nextTableName, realTables, searchGuests, seatedCounts, seatingGuests, tableKey, tableName, tablesProblem, tablesTonight } from './seating'
import type { SeatGuest, SeatTable, Ticket } from './types'

const t = (id: string, name: string, extra: Partial<SeatTable> = {}): SeatTable =>
  ({ id, name, shape: 'round', seats: 10, x: 0.5, y: 0.5, ...extra })

test('nextTableId is above the highest id and the clock, so a deleted table’s id never comes back', () => {
  expect(nextTableId([], 0)).toBe('t1')
  expect(nextTableId([t('t1', '1'), t('t7', 'VIP')], 0)).toBe('t8')
  expect(nextTableId([t('t7', 'VIP')], 1000)).toBe('t1000')
  expect(nextTableId([])).toMatch(/^t\d{13,}$/)
})
test('findTable also reads "Table 4" as 4, but a direct match wins and the stage never matches', () => {
  const stage = t('t9', 'Stage', { shape: 'stage' })
  expect(findTable([t('t1', '4')], 'Table 4')?.id).toBe('t1')
  expect(findTable([t('t1', '4')], 'table4')?.id).toBe('t1')
  expect(findTable([t('t1', '4'), t('t2', 'Table 4')], 'Table 4')?.id).toBe('t2')
  expect(findTable([stage], 'Table Stage')).toBeUndefined()
  expect(findTable([stage], 'stage')).toBeUndefined()
})
test('tableKey ignores case and spaces', () => expect(tableKey(' VIP  1 ')).toBe(tableKey('vip1')))
test('tablesProblem', () => {
  expect(tablesProblem([t('t1', '1'), t('t2', ' 1 ')])).toBe('Two tables are both called 1.')
  expect(tablesProblem([t('t1', 'VIP 1'), t('t2', 'vip1')])).toBe('Two tables are both called vip1.')
  expect(tablesProblem([t('t1', '')])).toBe('Every table needs a name.')
  expect(tablesProblem([t('t1', 'x'.repeat(31))])).toBe('Keep table names to 30 characters.')
  expect(tablesProblem([t('t1', '1', { seats: 0 })])).toBe('A table has 1 to 50 seats.')
  expect(tablesProblem([t('t1', '1', { seats: 51 })])).toBe('A table has 1 to 50 seats.')
  expect(tablesProblem([t('x1', '1')])).toBe('Something went wrong with the tables. Reload the page and try again.')
  expect(tablesProblem([t('t1', '1'), t('t1', '2')])).toBe('Something went wrong with the tables. Reload the page and try again.')
  expect(tablesProblem([t('t1', '1', { shape: 'oval' as never })])).toBe('Something went wrong with the tables. Reload the page and try again.')
  expect(tablesProblem([t('t1', 'Stage', { shape: 'stage', seats: 0 }), t('t2', '1')])).toBeNull()
  const wrong = 'Something went wrong with the tables. Reload the page and try again.'
  expect(tablesProblem([t('t1', 5 as never)])).toBe(wrong)
  expect(tablesProblem([t('t1', '1', { x: NaN })])).toBe(wrong)
  expect(tablesProblem([t('t1', '1', { y: '0.5' as never })])).toBe(wrong)
  expect(tablesProblem([t('t1', '1', { seats: 2.5 })])).toBe(wrong)
  expect(tablesProblem([t('t1', '1', { seats: '4' as never })])).toBe(wrong)
  expect(tablesProblem([t('t1', '1', { shape: 'stage', seats: 0 }), t('t2', '1')])).toBeNull() // a stage's name never clashes
  expect(tablesProblem(Array.from({ length: 201 }, (_, i) => t(`t${i + 1}`, String(i))))).toBe('Up to 200 tables.')
})
test('cleanTables trims names and keeps positions on the plan', () =>
  expect(cleanTables([t('t1', ' 4 ', { x: -0.2, y: 3.4 })])).toEqual([t('t1', '4', { x: 0, y: 3 })]))
test('cleanTables gives a stage no seats', () =>
  expect(cleanTables([t('t1', 'Stage', { shape: 'stage', seats: 8 })])[0].seats).toBe(0))
test('findTable matches by name, never the stage', () => {
  const list = [t('t1', 'Stage', { shape: 'stage', seats: 0 }), t('t2', 'Table 4')]
  expect(findTable(list, 'table4')?.id).toBe('t2')
  expect(findTable(list, 'stage')).toBeUndefined()
})
test('tableName and seatedCounts', () => {
  expect(tableName([t('t2', '4')], 't2')).toBe('4')
  expect(tableName([t('t2', '4')], 't9')).toBe('')
  expect(seatedCounts([{ tableId: 't1' }, { tableId: 't1' }, { tableId: '' }], [t('t1', '1')])).toEqual(new Map([['t1', 2]]))
})
test('seatedCounts skips ids of tables that are gone, and the stage', () => {
  const tables = [t('t1', '1'), t('t2', 'Stage', { shape: 'stage', seats: 0 })]
  expect(seatedCounts([{ tableId: 't1' }, { tableId: 't9' }, { tableId: 't2' }], tables)).toEqual(new Map([['t1', 1]]))
})
test('nextTableName is the lowest number no table uses', () => {
  expect(nextTableName([])).toBe('1')
  expect(nextTableName([t('t1', '1'), t('t2', ' 3 '), t('t3', 'VIP')])).toBe('2')
  expect(nextTableName([t('t1', '1'), t('t2', '2')])).toBe('3')
})

const g = (ticket: string, name: string, tableId = 't1'): SeatGuest => ({ ticket, name, tableId })
test('searchGuests matches names in any case and ticket numbers', () => {
  const guests = [g('A0057', 'Luwi Banda'), g('A0058', 'Chikondi')]
  const tables = [t('t1', '4')]
  expect(searchGuests(guests, tables, 'LUWI').map((r) => r.guest.ticket)).toEqual(['A0057'])
  expect(searchGuests(guests, tables, '57').map((r) => r.guest.ticket)).toEqual(['A0057'])
  expect(searchGuests(guests, tables, 'luwi')[0].table?.name).toBe('4')
})
test('searchGuests caps results at 8 and gives nothing for a blank query', () => {
  const guests = Array.from({ length: 12 }, (_, i) => g(`A${String(i + 1).padStart(4, '0')}`, `Guest ${i}`))
  expect(searchGuests(guests, [t('t1', '1')], 'guest')).toHaveLength(8)
  expect(searchGuests(guests, [t('t1', '1')], '  ')).toEqual([])
})
test('searchGuests has no table for an unseated guest, a deleted table or the stage', () => {
  const tables = [t('t1', '1'), t('t2', 'Stage', { shape: 'stage', seats: 0 })]
  expect(searchGuests([g('A0001', 'Ann', '')], tables, 'ann')[0].table).toBeUndefined()
  expect(searchGuests([g('A0001', 'Ann', 't9')], tables, 'ann')[0].table).toBeUndefined()
  expect(searchGuests([g('A0001', 'Ann', 't2')], tables, 'ann')[0].table).toBeUndefined()
})
test('searchGuests merges the scanner’s numberless tickets with the same name and table into one row', () => {
  const tables = [t('t1', '11'), t('t2', '13')]
  const group = [g('', 'Jherome Manalo', 't1'), g('', 'jherome manalo ', 't2'), g('', 'Jherome Manalo', 't2')]
  expect(searchGuests(group, tables, 'jher').map((r) => [r.table?.name, r.count])).toEqual([['11', 1], ['13', 2]])
  // With ticket numbers (the admin plan) every ticket stays its own row.
  expect(searchGuests([g('A0001', 'Ann'), g('A0002', 'Ann')], tables, 'ann')).toHaveLength(2)
})
test('realTables drops the stage and sorts by name, 2 before 10, without touching the list it was given', () => {
  const tables = [t('a', '10'), t('s', 'Stage', { shape: 'stage' }), t('b', '2'), t('c', 'VIP')]
  expect(realTables(tables).map((x) => x.name)).toEqual(['2', '10', 'VIP'])
  expect(tables.map((x) => x.name)).toEqual(['10', 'Stage', '2', 'VIP'])
})
test('seatingGuests keeps named tickets and only three fields', () => {
  const tk = (ticket: string, name: string) => ({ ticket, name, info: 'secret', notes: 'n', tableId: 't1', checkedInAt: '' }) as Ticket
  const out = seatingGuests([tk('A0001', 'Ann'), tk('A0002', ' ')])
  expect(out).toEqual([{ ticket: 'A0001', name: 'Ann', tableId: 't1' }])
  expect('info' in out[0]).toBe(false)
})
test('nextAngle turns a long table 45 degrees at a time, back to 0 after 135', () => {
  expect(nextAngle(undefined)).toBe(45)
  expect(nextAngle(45)).toBe(90)
  expect(nextAngle(135)).toBe(0)
})
test('tablesProblem allows an angle of 0, 45, 90 or 135, on a long table only', () => {
  const wrong = 'Something went wrong with the tables. Reload the page and try again.'
  expect(tablesProblem([t('t1', '1', { shape: 'long', angle: 30 as never })])).toBe(wrong)
  expect(tablesProblem([t('t1', '1', { angle: 45 })])).toBe(wrong)
  expect(tablesProblem([t('t1', 'Stage', { shape: 'stage', seats: 0, angle: 45 })])).toBe(wrong)
  expect(tablesProblem([t('t1', '1', { shape: 'long', angle: 90 })])).toBeNull()
})
test('cleanTables drops an angle of 0 and an angle on a round table', () => {
  expect(cleanTables([t('t1', '1', { shape: 'long', angle: 0 })])[0]).not.toHaveProperty('angle')
  expect(cleanTables([t('t1', '1', { angle: 45 })])[0]).not.toHaveProperty('angle')
  expect(cleanTables([t('t1', '1', { shape: 'long', angle: 135 })])[0].angle).toBe(135)
})

test('matchesTable finds a table by its name, with or without "table"', () => {
  expect(matchesTable('13', '13')).toBe(true)
  expect(matchesTable('13', ' Table 13 ')).toBe(true)
  expect(matchesTable('VIP', 'vip')).toBe(true)
  expect(matchesTable('VIP', 'table vip')).toBe(true)
  expect(matchesTable('13', '1')).toBe(false) // whole name only, so "1" doesn't list table 13
  expect(matchesTable('', '13')).toBe(false) // not seated
  expect(matchesTable('13', '')).toBe(false)
})

test('guestMatches lists the guests at a searched table first, then other matches', () => {
  const t = (ticket: string, name: string, tableId = '') => ({ ticket, name, info: '', notes: '', checkedInAt: '', tableId }) as Ticket
  const tables: SeatTable[] = [{ id: 't13', name: '13', shape: 'round', seats: 10, x: 0.5, y: 0.5 }]
  const tickets = [t('A0013', 'Ana'), t('A0130', ''), t('A0200', 'Ben', 't13'), t('A0300', 'Cy')]
  expect(guestMatches(tickets, tables, '13', 'all').map((x) => x.ticket)).toEqual(['A0200', 'A0013', 'A0130'])
  expect(guestMatches(tickets, tables, 'table 13', 'all').map((x) => x.ticket)).toEqual(['A0200'])
  expect(guestMatches(tickets, tables, '13', 'notgiven').map((x) => x.ticket)).toEqual(['A0130']) // the filter still applies
  expect(guestMatches(tickets, tables, '', 'all')).toHaveLength(4)
})

test('matchesTable reads a table renamed "Table 4" as 4, and ignores extra spaces', () => {
  expect(matchesTable('Table 4', '4')).toBe(true)
  expect(matchesTable('Table 4', 'table 4')).toBe(true)
  expect(matchesTable('VIP  Lounge', 'vip lounge')).toBe(true)
  expect(matchesTable('Table 4', '14')).toBe(false)
  expect(matchesTable('Table', 'table')).toBe(true) // a table literally called "Table"
})

test('tablesTonight counts from who has arrived; the stage never counts', () => {
  const tables = [t('t1', '1', { seats: 4 }), t('t2', '2', { seats: 2 }), t('t3', '10', { seats: 3 }), t('t9', 'Stage', { shape: 'stage', seats: 0 })]
  const k = (tableId: string, checkedInAt = '') => ({ tableId, checkedInAt })
  const tickets = [k('t1', 'x'), k('t1'), k('t2', 'x'), k('t2', 'x'), k('t2', 'x'), k('t9', 'x'), k('', 'x'), k('gone', 'x')]
  expect(arrivedByTable(tables, tickets)).toEqual(new Map([['t1', 1], ['t2', 3]]))
  const r = tablesTonight(tables, tickets)
  expect(r.count).toBe(3)
  expect(r.empty.map((x) => x.name)).toEqual(['10']) // t3: nobody seated, still empty
  expect(r.free.map((f) => [f.table.name, f.free])).toEqual([['1', 3], ['10', 3]]) // t2 over-full: 0 free, left out
  expect(r.freeSeats).toBe(6)
})

test('tablesTonight lists every table for walk-ins: in use with room (most room first), then empty, then full', () => {
  const tables = [t('a', '1', { seats: 4 }), t('b', '2', { seats: 2 }), t('c', '3', { seats: 5 }), t('d', '4', { seats: 6 }), t('e', '5', { seats: 6 })]
  const k = (tableId: string) => ({ tableId, checkedInAt: 'x' })
  const r = tablesTonight(tables, [k('a'), k('b'), k('b'), k('d'), k('e'), k('e')])
  expect(r.all.map((x) => [x.table.name, x.state, x.free])).toEqual([
    ['4', 'room', 5],
    ['5', 'room', 4],
    ['1', 'room', 3],
    ['3', 'empty', 5],
    ['2', 'full', 0],
  ])
})

test('roomOf: the saved room size in half-room steps from 1 to 3, or the normal room when missing or broken', () => {
  expect(roomOf(undefined)).toEqual({ w: 1, h: 1 })
  expect(roomOf({ w: 2, h: 1.5 })).toEqual({ w: 2, h: 1.5 })
  expect(roomOf({ w: 9, h: 0 })).toEqual({ w: 3, h: 1 })
  expect(roomOf({ w: 1.3, h: 'x' })).toEqual({ w: 1.5, h: 1 })
})

test('nextShrink takes the right strip first, then the bottom one, and is blocked while a table stands in it', () => {
  const at = (x: number, y: number) => t('a', '1', { x, y })
  expect(nextShrink({ w: 1, h: 1 }, [])).toBeNull()
  expect(nextShrink({ w: 2, h: 1.5 }, [at(0.5, 0.5)])).toEqual({ room: { w: 1.5, h: 1.5 }, ok: true })
  expect(nextShrink({ w: 2, h: 1.5 }, [at(1.8, 0.5)])).toEqual({ room: { w: 1.5, h: 1.5 }, ok: false })
  expect(nextShrink({ w: 1, h: 1.5 }, [at(0.5, 1.2)])).toEqual({ room: { w: 1, h: 1 }, ok: false })
  expect(nextShrink({ w: 1, h: 1.5 }, [at(0.5, 0.9)])).toEqual({ room: { w: 1, h: 1 }, ok: true })
})

test('cleanTables keeps tables on an extended room: up to 3 rooms across or down', () => {
  expect(cleanTables([t('t1', '1', { x: 2.4, y: 5 })])[0]).toMatchObject({ x: 2.4, y: 3 })
})
