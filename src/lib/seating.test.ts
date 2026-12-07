import { expect, test } from 'vitest'
import { cleanTables, findTable, nextTableId, nextTableName, seatedCounts, tableKey, tableName, tablesProblem } from './seating'
import type { SeatTable } from './types'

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
  expect(cleanTables([t('t1', ' 4 ', { x: -0.2, y: 1.4 })])).toEqual([t('t1', '4', { x: 0, y: 1 })]))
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
