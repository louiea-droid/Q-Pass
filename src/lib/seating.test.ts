import { expect, test } from 'vitest'
import { cleanTables, findTable, nextTableId, seatedCounts, tableKey, tableName, tablesProblem } from './seating'
import type { SeatTable } from './types'

const t = (id: string, name: string, extra: Partial<SeatTable> = {}): SeatTable =>
  ({ id, name, shape: 'round', seats: 10, x: 0.5, y: 0.5, ...extra })

test('nextTableId counts up from the highest id', () => {
  expect(nextTableId([])).toBe('t1')
  expect(nextTableId([t('t1', '1'), t('t7', 'VIP')])).toBe('t8')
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
  expect(seatedCounts([{ tableId: 't1' }, { tableId: 't1' }, { tableId: '' }])).toEqual(new Map([['t1', 2]]))
})
