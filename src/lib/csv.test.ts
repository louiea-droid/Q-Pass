import { describe, expect, test } from 'vitest'
import { decodeCsv, guestTemplateCsv, parseGuestCsv, planImport, ticketsCsv } from './csv'

const t = (o: Partial<Record<string, string>>) => ({
  ticket: '0001', name: '', info: '', notes: '', extra: {}, tableId: '', checkedInAt: '', checkedInBy: '', method: '' as const, ...o,
})

test('header row then one row per ticket, leading zeros kept as text', () => {
  const csv = ticketsCsv([t({ name: 'Juan' })])
  expect(csv.split('\r\n')[0]).toBe('Ticket,Name,Address,Notes,CheckedInAt,CheckedInBy,Method')
  expect(csv.split('\r\n')[1]).toBe('="0001",Juan,,,,,')
})

test('commas, quotes and line breaks are quoted', () => {
  expect(ticketsCsv([t({ name: 'Cruz, Juan "JC"', notes: 'line1\nline2' })]).split('\r\n').slice(1).join('\r\n')).toBe(
    '="0001","Cruz, Juan ""JC""",,"line1\nline2",,,',
  )
})

test('values that a spreadsheet would run as formulas are neutralised', () => {
  const line = ticketsCsv([t({ name: '=HYPERLINK("x")', info: '+1', notes: '@cmd' })]).split('\r\n')[1]
  expect(line).toBe('="0001","\'=HYPERLINK(""x"")",\'+1,\'@cmd,,,')
})

// ---- Guest list import ----

test('import: header row maps columns by name; ticket numbers are normalized', () => {
  expect(parseGuestCsv('Ticket,Name,Details,Notes\r\n57,Ana Cruz,Table 4,\r\n')).toEqual({
    rows: [{ line: 2, ticket: '0057', name: 'Ana Cruz', info: 'Table 4', notes: '', extra: {}, table: '' }],
    badLines: [],
  })
})

test('import: a file exported by this app reads back the same (BOM, ="0001", Address header)', () => {
  const csv = '﻿' + ticketsCsv([t({ name: 'Juan', info: 'VIP' }), t({ ticket: '0002', name: 'Cruz, Ana', notes: '=x' })])
  expect(parseGuestCsv(csv).rows).toEqual([
    { line: 2, ticket: '0001', name: 'Juan', info: 'VIP', notes: '', extra: {}, table: '' },
    { line: 3, ticket: '0002', name: 'Cruz, Ana', info: '', notes: '=x', extra: {}, table: '' },
  ])
})

test('import: without a header, columns are ticket, name, address, notes', () => {
  expect(parseGuestCsv('0012,Ben').rows).toEqual([{ line: 1, ticket: '0012', name: 'Ben', info: '', notes: '', extra: {}, table: '' }])
})

test('import: quoted cells with commas and doubled quotes', () => {
  expect(parseGuestCsv('"0013","Cruz, Ana ""Annie"""').rows[0].name).toBe('Cruz, Ana "Annie"')
})

test('import: CRLF, LF and blank lines all read the same', () => {
  const want = parseGuestCsv('1,A\r\n2,B').rows.map((r) => [r.ticket, r.name])
  expect(parseGuestCsv('1,A\n\n2,B\n').rows.map((r) => [r.ticket, r.name])).toEqual(want)
  expect(parseGuestCsv('1,A\n\n2,B\n').badLines).toEqual([])
})

test('import: lines without a valid ticket number are reported by line number', () => {
  expect(parseGuestCsv('Ticket,Name\nabc,Ana\n1234567890,Ben\n7,Cy').badLines).toEqual([2, 3])
})

test("import: a name that really starts with ' is kept", () => {
  expect(parseGuestCsv("1,'Tony").rows[0].name).toBe("'Tony")
})

const row = (ticket: string, name = '', info = '', notes = '', table = '') => ({ line: 1, ticket, name, info, notes, extra: {}, table })

test('planImport: tickets not in the event are listed and skipped', () => {
  expect(planImport(['0001'], [row('0001', 'Ana'), row('0999', 'Ben')])).toEqual({
    patches: [{ ticket: '0001', patch: { name: 'Ana' } }],
    unknown: ['0999'],
    unknownTables: [],
  })
})

test('planImport: blank cells are left out, so they keep what is there; empty rows are skipped', () => {
  expect(planImport(['0001', '0002'], [row('0001', '', 'VIP'), row('0002')]).patches).toEqual([
    { ticket: '0001', patch: { info: 'VIP' } },
  ])
})

test('planImport: the same ticket twice, the last row wins', () => {
  expect(planImport(['0001'], [row('0001', 'Ana', 'A'), row('0001', 'Ben')]).patches).toEqual([
    { ticket: '0001', patch: { name: 'Ben' } },
  ])
})

test('decodeCsv: UTF-8 files read as UTF-8, Excel’s default Windows-1252 CSV keeps ñ', () => {
  expect(decodeCsv(new TextEncoder().encode('Peña').buffer)).toBe('Peña')
  expect(decodeCsv(new Uint8Array([0x50, 0x65, 0xf1, 0x61]).buffer)).toBe('Peña')
})

test('import: common name headers like "Full Name" and "Guest name" are recognised', () => {
  expect(parseGuestCsv('Ticket No.,Full Name\n5,Ana').rows[0].name).toBe('Ana')
  expect(parseGuestCsv('Ticket,Guest name,Details\n5,Ben,VIP').rows[0]).toMatchObject({ name: 'Ben', info: 'VIP' })
})

test('guest template: header plus every ticket number with blank cells, and it imports back without changing anything', () => {
  const csv = guestTemplateCsv([t({ ticket: '0001', name: 'Juan' }), t({ ticket: '0002' })])
  expect(csv.split('\r\n')).toEqual(['Ticket,Name,Address,Notes', '="0001",,,', '="0002",,,'])
  const { rows, badLines } = parseGuestCsv(csv)
  expect(badLines).toEqual([])
  expect(planImport(['0001', '0002'], rows).patches).toEqual([])
})

test('ticketsCsv adds a Ticket type column for events with categories', () => {
  const cats = [{ name: 'Kids', letter: 'K', from: '0001', to: '0300' }]
  const t = { ticket: 'K0001', name: 'Ann', info: '', notes: '', extra: {}, tableId: '', checkedInAt: '', checkedInBy: '', method: '' as const }
  const [head, row] = ticketsCsv([t], cats).split('\r\n')
  expect(head.startsWith('Ticket,Ticket type,Name')).toBe(true)
  expect(row.startsWith('="K0001",Kids,Ann')).toBe(true)
})

describe('guest columns', () => {
  const cols = [{ id: 'c1', name: 'Phone' }, { id: 'c2', name: 'Table no.' }]

  test('ticketsCsv puts the extra columns after Address', () => {
    const [head, row] = ticketsCsv([{ ...t({ name: 'Ann', info: '1 Main St' }), extra: { c2: '4' } }], [], cols).split('\r\n')
    expect(head).toBe('Ticket,Name,Address,Phone,Table no.,Notes,CheckedInAt,CheckedInBy,Method')
    expect(row).toBe('="0001",Ann,1 Main St,,4,,,,')
  })

  test('the template has the extra columns too', () =>
    expect(guestTemplateCsv([t({})], cols).split('\r\n')).toEqual(['Ticket,Name,Address,Phone,Table no.,Notes', '="0001",,,,,']))

  test('upload fills extra columns by header name (any case); columns the event lacks are ignored', () => {
    const { rows } = parseGuestCsv('Ticket,Name,phone,Shoe size\n5,Ben,0917,42', cols)
    expect(rows[0]).toMatchObject({ ticket: '0005', name: 'Ben', extra: { c1: '0917' } })
  })

  test('old files with Info or Details headers still fill Address', () => {
    expect(parseGuestCsv('Ticket,Name,Info\n5,Ben,x').rows[0].info).toBe('x')
    expect(parseGuestCsv('Ticket,Name,Details\n5,Ben,y').rows[0].info).toBe('y')
    expect(parseGuestCsv('Ticket,Name,Address\n5,Ben,z').rows[0].info).toBe('z')
  })

  test('planImport sends non-blank extra values only', () => {
    const { rows } = parseGuestCsv('Ticket,Name,Phone,Table no.\n5,Ben,0917,\n6,,,', cols)
    expect(planImport(['0005', '0006'], rows).patches).toEqual([{ ticket: '0005', patch: { name: 'Ben', extra: { c1: '0917' } } }])
  })
})

test('a column called "Notes for usher" reads back into itself, not into Notes', () => {
  const cols = [{ id: 'c1', name: 'Notes for usher' }]
  const csv = ticketsCsv([{ ...t({ name: 'Ann', notes: 'VIP' }), extra: { c1: 'Gate 2' } }], [], cols)
  expect(parseGuestCsv(csv, cols).rows[0]).toMatchObject({ notes: 'VIP', extra: { c1: 'Gate 2' } })
})

describe('Table column', () => {
  const tb = (id: string, name: string) => ({ id, name, shape: 'round' as const, seats: 10, x: 0.5, y: 0.5 })

  test('upload reads the Table cell; blank stays blank', () => {
    expect(parseGuestCsv('Ticket,Name,Table\n1,Ana,4\n2,Ben,').rows.map((r) => r.table)).toEqual(['4', ''])
  })

  test('an event column called Table is not the Table column', () => {
    const r = parseGuestCsv('Ticket,Name,Table\n1,Ana,4', [{ id: 'c1', name: 'Table' }]).rows[0]
    expect(r.extra).toEqual({})
    expect(r.table).toBe('4')
  })

  test('planImport seats guests on known tables and lists unknown ones', () => {
    const rows = [row('0001', 'Ana', '', '', '4'), row('0002', 'Ben', '', '', '99'), row('0003', 'Cy')]
    expect(planImport(['0001', '0002', '0003'], rows, [tb('t1', '4')])).toEqual({
      patches: [
        { ticket: '0001', patch: { name: 'Ana', tableId: 't1' } },
        { ticket: '0002', patch: { name: 'Ben' } },
        { ticket: '0003', patch: { name: 'Cy' } },
      ],
      unknown: [],
      unknownTables: ['99'],
    })
  })
})
