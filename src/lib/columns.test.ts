import { expect, test } from 'vitest'
import { cleanColumns, columnsProblem, nextColumnId, ticketChanges } from './columns'

const col = (id: string, name: string) => ({ id, name })

test('nextColumnId counts up from the highest id, never reusing one', () => {
  expect(nextColumnId([])).toBe('c1')
  expect(nextColumnId([col('c1', 'Phone'), col('c4', 'Table')])).toBe('c5')
})

test('a column already named Table keeps saving; only new or renamed ones are refused', () => {
  const saved = [col('c1', 'Table')]
  expect(columnsProblem([col('c1', ' table ')], saved)).toBeNull()
  expect(columnsProblem([col('c2', 'Table')], saved)).toBe('Table is already a column.')
  expect(columnsProblem([col('c1', 'Table')], [col('c1', 'Phone')])).toBe('Table is already a column.')
})
test('columnsProblem', () => {
  expect(columnsProblem([col('c1', 'Phone'), col('c2', 'phone')])).toBe('Two columns are both called phone.')
  expect(columnsProblem([col('c1', 'address')])).toBe('Address is already a column.')
  expect(columnsProblem([col('c1', 'Notes')])).toBe('Note is already a column.')
  expect(columnsProblem([col('c1', 'table')])).toBe('Table is already a column.')
  expect(columnsProblem([col('c1', 'x'.repeat(31))])).toBe('Keep column names to 30 characters.')
  expect(columnsProblem(Array.from({ length: 11 }, (_, i) => col(`c${i + 1}`, `Col ${i}`)))).toBe('Up to 10 extra columns.')
  expect(columnsProblem([col('c1', 'Phone'), col('c2', 'Table no.')])).toBeNull()
})

test('a renamed column keeps its id, and is fine', () => {
  expect(columnsProblem([col('c1', 'Mobile')])).toBeNull()
  expect(cleanColumns([col('c1', '  Mobile ')])).toEqual([col('c1', 'Mobile')])
})

test('cleanColumns trims names and drops rows left blank', () =>
  expect(cleanColumns([col('c1', ' Phone '), col('c2', '  ')])).toEqual([col('c1', 'Phone')]))

test('ticketChanges sends only changed cells; extra columns go under extra by id', () => {
  const saved = { name: 'Ann', info: '1 Main St', notes: '', 'x:c1': '0917', 'x:c2': '' }
  expect(ticketChanges({ ...saved, info: '2 Main St', 'x:c2': '4' }, saved)).toEqual({ info: '2 Main St', extra: { c2: '4' } })
  expect(ticketChanges(saved, saved)).toEqual({})
})

test('Info and Details are old names for Address, so they are taken too', () => {
  expect(columnsProblem([col('c1', 'Details')])).toBe('Address is already a column.')
  expect(columnsProblem([col('c1', 'info')])).toBe('Address is already a column.')
})

test('column ids must look like c1 and be different', () => {
  expect(columnsProblem([col('x', 'Phone')])).toBe('Something went wrong with the columns. Reload the page and try again.')
  expect(columnsProblem([col('c1', 'Phone'), col('c1', 'Table')])).toBe('Something went wrong with the columns. Reload the page and try again.')
})
