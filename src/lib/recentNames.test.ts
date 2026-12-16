import { expect, test } from 'vitest'
import { addName, parseNames, removeName } from './recentNames'

test('addName puts the newest first, keeps one of each name (any case or spacing), and at most 5', () => {
  expect(addName(['Juan', 'Ana'], '  maria ')).toEqual(['maria', 'Juan', 'Ana'])
  expect(addName(['Juan', 'Ana'], 'ana')).toEqual(['ana', 'Juan'])
  expect(addName(['A', 'B', 'C', 'D', 'E'], 'F')).toEqual(['F', 'A', 'B', 'C', 'D'])
  expect(addName(['Juan'], '   ')).toEqual(['Juan'])
})

test('removeName drops it in any case; parseNames survives junk', () => {
  expect(removeName(['Maria', 'Juan'], 'maria')).toEqual(['Juan'])
  expect(parseNames(null)).toEqual([])
  expect(parseNames('not json')).toEqual([])
  expect(parseNames('{"a":1}')).toEqual([])
  expect(parseNames('["Ana", 5, ""]')).toEqual(['Ana'])
})
