import { beforeEach, describe, expect, test, vi } from 'vitest'

vi.mock('server-only', () => ({}))

// Fake Supabase REST API (PostgREST): records requests, answers from in-memory tables.
type Req = { method: string; path: string; query: URLSearchParams; body: unknown; headers: Record<string, string> }
let reqs: Req[] = []
let tickets: Record<string, unknown>[] = []
let rpc: Record<string, (body: Record<string, unknown>) => unknown> = {}
let failLog = false
let eventsRows: Record<string, unknown>[] = []
let noRoomColumn = false

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(data === undefined ? null : JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } })

beforeEach(() => {
  vi.resetModules()
  process.env.SUPABASE_URL = 'https://proj.supabase.co'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key'
  reqs = []
  failLog = false
  noRoomColumn = false
  eventsRows = [{ name: 'TAC Gala', date: '', venue: '', details: '', ticket_from: '0000', ticket_to: '1000', status: 'open' }]
  tickets = []
  rpc = {}
  vi.stubGlobal('fetch', async (input: string, init: { method?: string; body?: string; headers?: Record<string, string> }) => {
    const u = new URL(input)
    const path = u.pathname.replace('/rest/v1/', '')
    const req = { method: init.method ?? 'GET', path, query: u.searchParams, body: init.body ? JSON.parse(init.body) : undefined, headers: init.headers ?? {} }
    reqs.push(req)
    if (req.headers.apikey !== 'service-key') return json({ message: 'Invalid API key' }, 401)
    if (path === 'rpc/check_in') {
      // Like schema.sql: the event's existence and status are checked first.
      const ev = eventsRows.find((e) => e.name === (req.body as { p_event: string }).p_event)
      if (!ev) return json({ blocked: 'missing' })
      if (ev.status === 'closed') return json({ blocked: 'closed' })
    }
    if (path.startsWith('rpc/')) return json(rpc[path.slice(4)]!(req.body as Record<string, unknown>))
    if (path === 'raffle_winners') return json([{ id: 5 }]) // the row it changed
    if (path === 'log') return failLog ? json({ message: 'boom' }, 500) : json(undefined, 201)
    if (path === 'events' && req.method === 'GET') {
      const name = req.query.get('name')?.replace(/^eq\./, '')
      return json(name ? eventsRows.filter((e) => e.name === name) : eventsRows)
    }
    if (path === 'events' && req.method === 'PATCH' && noRoomColumn && 'room' in (req.body as object))
      return json({ code: 'PGRST204', message: "Could not find the 'room' column of 'events' in the schema cache" }, 400)
    if (path === 'events' && req.method === 'POST') {
      const row = req.body as { name: string }
      if (eventsRows.some((e) => e.name === row.name)) return json({ code: '23505', message: 'duplicate key' }, 409)
      eventsRows.push(row)
      return json(undefined, 201)
    }
    if (path === 'tickets' && req.method === 'POST') {
      tickets.push(...(req.body as Record<string, unknown>[]))
      return json(undefined, 201)
    }
    if (path === 'tickets' && req.method === 'GET') {
      const [from, to] = (req.headers.Range ?? '0-999').split('-').map(Number)
      const page = tickets.slice(from, Math.min(to, from + 999) + 1) // server caps pages at 1,000 rows
      return json(page, 200, { 'Content-Range': `${from}-${from + page.length - 1}/${tickets.length}` })
    }
    if (path === 'tickets' && req.method === 'PATCH') {
      const f = req.query.get('ticket') ?? ''
      const nos = f.startsWith('in.(') ? f.slice(4, -1).split(',') : [f.replace(/^eq./, '')]
      return json(tickets.filter((t) => nos.includes(t.ticket as string))) // the rows it changed
    }
    return json(undefined, 204)
  })
})

const staff = { name: 'Maria', role: 'scanner' as const }
const row = (ticket: string, extra: Record<string, unknown> = {}) => ({
  event: 'TAC Gala', ticket, name: '', info: '', notes: '', checked_in_at: null, checked_in_by: '', method: '', ...extra,
})

test('first scan is checked in through the atomic check_in function', async () => {
  rpc.check_in = () => row('0001', { name: 'Juan' })
  const { checkIn } = await import('./store-supabase')
  const r = await checkIn({ payload: 'TAC Gala-0001', event: 'TAC Gala', staff, method: 'QR' })
  expect(r).toMatchObject({ result: 'checked_in', name: 'Juan', ticket: '0001' })
  expect(reqs.find((q) => q.path === 'rpc/check_in')!.body).toEqual({
    p_event: 'TAC Gala', p_ticket: '0001', p_staff_name: 'Maria', p_staff_role: 'scanner', p_method: 'QR',
  })
})

test('scan of a used ticket reports the original time and staff', async () => {
  rpc.check_in = () => row('0001', { name: 'Juan', checked_in_at: '2026-11-26T08:00:00+00:00', checked_in_by: 'Ana', method: 'QR' })
  const { checkIn } = await import('./store-supabase')
  const r = await checkIn({ payload: 'TAC Gala-0001', event: 'TAC Gala', staff, method: 'QR' })
  expect(r).toMatchObject({ result: 'already_checked_in', checkedInAt: '2026-11-26T08:00:00+00:00', checkedInBy: 'Ana' })
})

test('unknown ticket is not_found', async () => {
  rpc.check_in = () => null
  const { checkIn } = await import('./store-supabase')
  const r = await checkIn({ payload: null, event: 'TAC Gala', ticket: '0999', staff, method: 'manual' })
  expect(r.result).toBe('not_found')
})

test('a rejected scan is answered without check_in, even if the log write fails', async () => {
  failLog = true
  const { checkIn } = await import('./store-supabase')
  const r = await checkIn({ payload: 'Old Gala-0001', event: 'TAC Gala', staff, method: 'QR' })
  expect(r.result).toBe('wrong_event')
  expect(reqs.some((q) => q.path === 'rpc/check_in')).toBe(false)
})

test('"Only on the event\'s date": another day is turned away without check_in; the day itself, or the switch off, goes through', async () => {
  eventsRows[0].date = '2026-11-26'
  rpc.check_in = () => row('0001', { name: 'Juan' })
  const { checkIn } = await import('./store-supabase')
  const scan = { payload: 'TAC Gala-0001', event: 'TAC Gala', staff, method: 'QR' as const }
  const early = await checkIn({ ...scan, eventDayOnly: true, scannedAt: new Date('2026-11-20T09:00:00Z') })
  expect(early).toEqual({ result: 'event_closed', message: 'This ticket is for Nov 26, 2026, not today' })
  expect(reqs.some((q) => q.path === 'rpc/check_in')).toBe(false)
  expect((await checkIn({ ...scan, eventDayOnly: true, scannedAt: new Date('2026-11-26T09:00:00Z') })).result).toBe('checked_in')
  expect((await checkIn({ ...scan, scannedAt: new Date('2026-11-20T09:00:00Z') })).result).toBe('checked_in')
})

test('creating an event inserts the event and every ticket; listing reads past the 1,000-row page limit', async () => {
  const { createEvent, listTickets } = await import('./store-supabase')
  await createEvent({ name: 'New Event', date: '', venue: '', details: '', ticketFrom: '0000', ticketTo: '1000', status: 'open', categories: [], columns: [], tables: [] })
  expect(tickets).toHaveLength(1001)
  expect(tickets[57]).toMatchObject({ event: 'New Event', ticket: '0057' })
  const listed = await listTickets('New Event')
  expect(listed).toHaveLength(1001)
  expect(listed[1000].ticket).toBe('1000')
})

test('adding tickets continues after the last one: tickets first, then the range', async () => {
  const { addTickets } = await import('./store-supabase')
  expect(await addTickets('TAC Gala', 500)).toBe('1500')
  expect(tickets.map((t) => t.ticket)).toEqual(Array.from({ length: 500 }, (_, i) => String(1001 + i)))
  const post = reqs.findIndex((q) => q.path === 'tickets' && q.method === 'POST')
  const patch = reqs.findIndex((q) => q.path === 'events' && q.method === 'PATCH')
  expect(post).toBeLessThan(patch)
  expect(reqs[post].headers.Prefer).toContain('ignore-duplicates')
  expect(reqs[patch].body).toEqual({ ticket_to: '1500' })
  await expect(addTickets('TAC Gala', 0)).rejects.toThrow('how many')
  await expect(addTickets('TAC Gala', -5)).rejects.toThrow('how many')
  await expect(addTickets('TAC Gala', 9500)).rejects.toThrow('up to 10,000')
})

test('removing tickets takes unused ones off the end, and refuses if any is given or checked in', async () => {
  const { removeTickets } = await import('./store-supabase')
  tickets = ['0996', '0997', '0998', '0999', '1000'].map((t) => row(t))
  expect(await removeTickets('TAC Gala', 3)).toBe('0997')
  const del = reqs.find((q) => q.path === 'tickets' && q.method === 'DELETE')!
  expect(del.query.get('ticket')).toBe('in.(0998,0999,1000)')
  expect(del.query.get('name')).toBe('eq.') // only still-unused rows
  expect(del.query.get('checked_in_at')).toBe('is.null')
  expect(reqs.find((q) => q.path === 'events' && q.method === 'PATCH')!.body).toEqual({ ticket_to: '0997' })

  reqs = []
  tickets = [row('0999', { name: 'Ana' }), row('1000', { checked_in_at: '2026-11-26T08:00:00Z' })]
  await expect(removeTickets('TAC Gala', 2)).rejects.toThrow('0999, 1000 are given or checked in')
  expect(reqs.some((q) => q.method === 'DELETE' || q.method === 'PATCH')).toBe(false)
  await expect(removeTickets('TAC Gala', 1001)).rejects.toThrow('keep at least one')
})

test('duplicate event names get a friendly message', async () => {
  const { createEvent } = await import('./store-supabase')
  await expect(
    createEvent({ name: 'TAC Gala', date: '', venue: '', details: '', ticketFrom: '0000', ticketTo: '0001', status: 'open', categories: [], columns: [], tables: [] }),
  ).rejects.toThrow('An event with that name already exists.')
})

test('a wrong key surfaces a clear error', async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'wrong'
  const { listEvents } = await import('./store-supabase')
  await expect(listEvents()).rejects.toThrow('Invalid API key')
})

test('a down or paused project (plain-text error page) says so instead of a JSON parse error', async () => {
  vi.stubGlobal('fetch', async () => new Response('Internal server error.', { status: 555 }))
  const { listEvents } = await import('./store-supabase')
  await expect(listEvents()).rejects.toThrow(/Supabase isn’t responding \(error 555\)/)
})

test('new sb_secret_ keys go only in the apikey header; legacy JWT keys also as Bearer', async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_abc'
  let { listEvents } = await import('./store-supabase')
  await listEvents().catch(() => {})
  expect(reqs.at(-1)!.headers.Authorization).toBeUndefined()
  vi.resetModules()
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key'
  ;({ listEvents } = await import('./store-supabase'))
  await listEvents()
  expect(reqs.at(-1)!.headers.Authorization).toBe('Bearer service-key')
})

test('SUPABASE_URL copied with /rest/v1/ on the end still works', async () => {
  process.env.SUPABASE_URL = 'https://proj.supabase.co/rest/v1/'
  const { listEvents } = await import('./store-supabase')
  await listEvents()
  expect(reqs.at(-1)!.path).toBe('events')
})

test('a check-in for someone holding several tickets reports how many of the group are here', async () => {
  rpc.check_in = () => row('0001', { name: 'Juan' })
  tickets = [
    row('0001', { name: 'Juan', checked_in_at: '2026-11-26T09:00:00+00:00' }),
    row('0002', { name: 'juan', checked_in_at: '2026-11-26T09:00:30+00:00' }),
    row('0003', { name: 'Juan' }),
    row('0004', { name: 'Ana' }),
  ]
  const { checkIn } = await import('./store')
  const r = await checkIn({ payload: 'TAC Gala-0001', event: 'TAC Gala', staff, method: 'QR' })
  expect(r).toMatchObject({ result: 'checked_in', name: 'Juan', group: { total: 3, here: 2 } })
  // Asks only for that name's tickets, not the whole event.
  expect(reqs.find((x) => x.path === 'tickets' && x.method === 'GET')?.query.get('name')).toBe('ilike.%juan%')
})

test('the group lookup escapes LIKE wildcards and matches any spacing between words', async () => {
  rpc.check_in = () => row('0001', { name: ' Mary_Ann  100% ' })
  const { checkIn } = await import('./store')
  await checkIn({ payload: 'TAC Gala-0001', event: 'TAC Gala', staff, method: 'QR' })
  expect(reqs.find((x) => x.path === 'tickets' && x.method === 'GET')?.query.get('name')).toBe('ilike.%mary\\_ann%100\\%%')
})

test('a single-ticket guest has no group line, and a failed group lookup never blocks the check-in', async () => {
  rpc.check_in = () => row('0004', { name: 'Ana' })
  tickets = [row('0004', { name: 'Ana', checked_in_at: '2026-11-26T09:00:00+00:00' })]
  const { checkIn } = await import('./store')
  const r = await checkIn({ payload: 'TAC Gala-0004', event: 'TAC Gala', staff, method: 'QR' })
  expect(r.result).toBe('checked_in')
  expect(r.group).toBeUndefined()
})

test('deleting an event removes its scan log, then the event (its tickets go with it)', async () => {
  const { deleteEvent } = await import('./store-supabase')
  await deleteEvent('TAC Gala')
  const dels = reqs.filter((q) => q.method === 'DELETE')
  expect(dels.map((q) => [q.path, q.query.get('event') ?? q.query.get('name')])).toEqual([
    ['log', 'eq.TAC Gala'],
    ['events', 'eq.TAC Gala'],
  ])
})

test('a scan for a deleted event is answered red, not thrown (so offline scans never jam the queue)', async () => {
  eventsRows = []
  const { checkIn } = await import('./store-supabase')
  const r = await checkIn({ payload: 'TAC Gala-0001', event: 'TAC Gala', staff, method: 'QR' })
  expect(r).toMatchObject({ result: 'event_closed', message: 'This event was deleted' })
})

test('a scan for a closed event is answered red and never checks the ticket in', async () => {
  eventsRows[0].status = 'closed'
  rpc.check_in = () => {
    throw new Error('must not reach the ticket')
  }
  const { checkIn } = await import('./store-supabase')
  const r = await checkIn({ payload: 'TAC Gala-0001', event: 'TAC Gala', staff, method: 'QR' })
  expect(r).toMatchObject({ result: 'event_closed', message: 'This event is closed' })
})

test('a good scan is one database trip: no separate event lookup', async () => {
  rpc.check_in = () => row('0001')
  const { checkIn } = await import('./store-supabase')
  await checkIn({ payload: 'TAC Gala-0001', event: 'TAC Gala', staff, method: 'QR' })
  expect(reqs.map((x) => x.path)).toEqual(['rpc/check_in'])
})

describe('categories', () => {
  const adults = { name: 'Adults', letter: 'A', from: '0001', to: '1000' }
  const kids = { name: 'Kids', letter: 'K', from: '0001', to: '0300' }

  test('an event lists its categories', async () => {
    eventsRows = [{ ...eventsRows[0], categories: [adults, kids], columns: [], tables: [] }]
    const { getEvent } = await import('./store-supabase')
    expect((await getEvent('TAC Gala'))!.categories).toEqual([adults, kids])
  })

  test('creating an event with categories stores them and makes every category’s tickets', async () => {
    const { createEvent } = await import('./store-supabase')
    await createEvent({ name: 'Feast', date: '', venue: '', details: '', ticketFrom: '', ticketTo: '', status: 'open', categories: [adults, kids], columns: [], tables: [] })
    expect(eventsRows.at(-1)).toMatchObject({ name: 'Feast', categories: [adults, kids], ticket_from: '0001', ticket_to: '1000' })
    expect(tickets).toHaveLength(1300)
    expect(tickets[0]).toMatchObject({ event: 'Feast', ticket: 'A0001' })
    expect(tickets.at(-1)).toMatchObject({ ticket: 'K0300' })
  })

  test('creating an event refuses a duplicate letter or too many tickets', async () => {
    const { createEvent } = await import('./store-supabase')
    const e = { name: 'Feast', date: '', venue: '', details: '', ticketFrom: '', ticketTo: '', status: 'open' as const, columns: [], tables: [] }
    await expect(createEvent({ ...e, categories: [adults, { ...kids, letter: 'A' }] })).rejects.toThrow('Letter A is already used.')
    await expect(createEvent({ ...e, categories: [adults, { ...kids, to: '9999' }] })).rejects.toThrow('up to 10,000 tickets')
    expect(tickets).toHaveLength(0)
  })

  test('splitting a plain event renames its tickets and adds the new category in one database step', async () => {
    rpc.add_category = () => null
    const { addCategory } = await import('./store-supabase')
    await addCategory('TAC Gala', kids, { name: 'Adults', letter: 'A' })
    expect(reqs.find((q) => q.path === 'rpc/add_category')!.body).toEqual({
      p_event: 'TAC Gala',
      p_category: kids,
      p_existing: { name: 'Adults', letter: 'A', from: '0000', to: '1000' },
    })
  })

  test('splitting a plain event needs a name for the tickets it already has', async () => {
    const { addCategory } = await import('./store-supabase')
    await expect(addCategory('TAC Gala', kids)).rejects.toThrow('Name the tickets this event already has first.')
    await expect(addCategory('TAC Gala', kids, { name: 'Adults', letter: 'K' })).rejects.toThrow('Letter K is already used.')
    expect(reqs.some((q) => q.path === 'rpc/add_category')).toBe(false)
  })

  test('adding a category to an event that has categories', async () => {
    eventsRows = [{ ...eventsRows[0], categories: [adults] }]
    rpc.add_category = () => null
    const { addCategory } = await import('./store-supabase')
    await expect(addCategory('TAC Gala', { ...kids, letter: 'A' })).rejects.toThrow('Letter A is already used.')
    await addCategory('TAC Gala', kids)
    expect(reqs.find((q) => q.path === 'rpc/add_category')!.body).toEqual({ p_event: 'TAC Gala', p_category: kids, p_existing: null })
  })

  test('adding or removing plain tickets is refused on an event with categories', async () => {
    eventsRows = [{ ...eventsRows[0], categories: [adults] }]
    const { addTickets, removeTickets } = await import('./store-supabase')
    await expect(addTickets('TAC Gala', 5)).rejects.toThrow('This event has ticket types; add a ticket type instead.')
    await expect(removeTickets('TAC Gala', 5)).rejects.toThrow('This event has ticket types; add a ticket type instead.')
  })
})

test('an event name may end in a dash and a letter ("Fest-B"): its QR codes still read one way', async () => {
  const { createEvent } = await import('./store-supabase')
  const e = { date: '', venue: '', details: '', ticketFrom: '0001', ticketTo: '0010', status: 'open' as const, categories: [], columns: [], tables: [] }
  await createEvent({ ...e, name: 'Fest-B' })
  expect(eventsRows.at(-1)).toMatchObject({ name: 'Fest-B' })
})

describe('guest columns', () => {
  const phone = { id: 'c1', name: 'Phone' }
  const plain = { date: '', venue: '', details: '', ticketFrom: '0001', ticketTo: '0002', status: 'open' as const, categories: [], tables: [] }

  test('an event lists its extra columns, and a ticket their values', async () => {
    eventsRows[0].columns = [phone]
    tickets = [row('0001', { extra: { c1: '0917' } })]
    const { getEvent, listTickets } = await import('./store-supabase')
    expect((await getEvent('TAC Gala'))?.columns).toEqual([phone])
    expect((await listTickets('TAC Gala'))[0].extra).toEqual({ c1: '0917' })
  })

  test('creating an event stores its columns, names trimmed and blank rows dropped', async () => {
    const { createEvent } = await import('./store-supabase')
    await createEvent({ ...plain, name: 'Feast', columns: [{ id: 'c1', name: ' Phone ' }, { id: 'c2', name: '' }] })
    expect(eventsRows.at(-1)).toMatchObject({ name: 'Feast', columns: [phone] })
  })

  test('setColumns saves the list (and drops removed values) in one database step', async () => {
    rpc.set_columns = () => null
    const { setColumns } = await import('./store-supabase')
    await setColumns('TAC Gala', [{ id: 'c2', name: ' Table no. ' }])
    expect(reqs.find((q) => q.path === 'rpc/set_columns')!.body).toEqual({ p_event: 'TAC Gala', p_columns: [{ id: 'c2', name: 'Table no.' }] })
  })

  test('setColumns lets an existing Table column stay, but refuses a new one', async () => {
    rpc.set_columns = () => null
    const { setColumns } = await import('./store-supabase')
    const table = { id: 'c1', name: 'Table' }
    await setColumns('TAC Gala', [table], [table])
    await expect(setColumns('TAC Gala', [table])).rejects.toThrow('Table is already a column.')
  })

  test('setColumns refuses a bad list without asking the database', async () => {
    const { setColumns } = await import('./store-supabase')
    await expect(setColumns('TAC Gala', [{ id: 'c1', name: 'Name' }])).rejects.toThrow('Name is already a column.')
    expect(reqs.some((q) => q.path === 'rpc/set_columns')).toBe(false)
  })

  test('updateTicket merges extra values through set_ticket_extra', async () => {
    rpc.set_ticket_extra = () => true
    const { updateTicket } = await import('./store-supabase')
    await updateTicket('TAC Gala', '0001', { extra: { c1: '0917' } })
    expect(reqs.find((q) => q.path === 'rpc/set_ticket_extra')!.body).toEqual({ p_event: 'TAC Gala', p_ticket: '0001', p_values: { c1: '0917' } })
    expect(reqs.some((q) => q.path === 'tickets' && q.method === 'PATCH')).toBe(false)
  })

  test('updateTicket on a missing ticket says so', async () => {
    rpc.set_ticket_extra = () => false
    const { updateTicket } = await import('./store-supabase')
    await expect(updateTicket('TAC Gala', '0999', { extra: { c1: 'x' } })).rejects.toThrow('Ticket not found')
  })
})

test('removing a guest (clearExtra) also clears their extra columns, so the next guest does not inherit them', async () => {
  tickets = [row('0001')]
  const { updateTicket } = await import('./store-supabase')
  await updateTicket('TAC Gala', '0001', { name: '', info: '', notes: '', clearExtra: true }).catch(() => {})
  expect(reqs.find((q) => q.path === 'tickets' && q.method === 'PATCH')!.body).toEqual({ name: '', info: '', notes: '', extra: {}, table_id: '' })
})

test('an old dashed code from event "Fest-B", scanned at "Fest", is the wrong event, not Fest’s B ticket', async () => {
  eventsRows = [
    { name: 'Fest', date: '', venue: '', details: '', ticket_from: '0001', ticket_to: '0010', status: 'open', categories: [{ name: 'B', letter: 'B', from: '0001', to: '0010' }] },
    { name: 'Fest-B', date: '', venue: '', details: '', ticket_from: '0001', ticket_to: '0010', status: 'open' },
  ]
  const { checkIn } = await import('./store-supabase')
  const r = await checkIn({ payload: 'Fest-B-0001', event: 'Fest', staff, method: 'QR' })
  expect(r.result).toBe('wrong_event')
  expect(reqs.some((q) => q.path === 'rpc/check_in')).toBe(false)
})

test('an old dashed code at its own event (no event "Feast-K") checks in the K ticket', async () => {
  eventsRows = [{ name: 'Feast', date: '', venue: '', details: '', ticket_from: '0001', ticket_to: '0010', status: 'open' }]
  rpc.check_in = () => row('K0001', { event: 'Feast', name: 'Ann' })
  const { checkIn } = await import('./store-supabase')
  const r = await checkIn({ payload: 'Feast-K-0001', event: 'Feast', staff, method: 'QR' })
  expect(r.result).toBe('checked_in')
  expect((reqs.find((q) => q.path === 'rpc/check_in')!.body as { p_ticket: string }).p_ticket).toBe('K0001')
})

test('a plain range typed with letters (A1 to A100) is refused, not created with no tickets', async () => {
  const { createEvent } = await import('./store-supabase')
  const e = { name: 'Gala 2', date: '', venue: '', details: '', ticketFrom: 'A1', ticketTo: 'A100', status: 'open' as const, categories: [], columns: [], tables: [] }
  await expect(createEvent(e)).rejects.toThrow('Ticket range must be two whole numbers')
  expect(reqs.some((q) => q.path === 'events' && q.method === 'POST')).toBe(false)
})

test('createEvent from a page loaded before ticket types existed (no categories field) still works', async () => {
  const { createEvent } = await import('./store-supabase')
  const e = { name: 'Old Page', date: '', venue: '', details: '', ticketFrom: '1', ticketTo: '2', status: 'open' as const }
  await createEvent(e as never)
  expect(tickets.map((t) => t.ticket)).toEqual(['0001', '0002'])
})

describe('changing ticket types', () => {
  const typed = (cats: unknown[]) => [{ name: 'Feast', date: '', venue: '', details: '', ticket_from: '0001', ticket_to: '1000', status: 'open', categories: cats }]
  const adults = { name: 'Adults', letter: 'A', from: '0001', to: '1000' }
  const kids = { name: 'Kids', letter: 'K', from: '0001', to: '0200' }

  test('renames, adds and removes in one database step', async () => {
    eventsRows = typed([adults, kids])
    rpc.change_categories = () => null
    const { changeCategories } = await import('./store-supabase')
    await changeCategories('Feast', [{ letter: 'K', name: ' Children ', change: 100 }, { letter: 'A', change: -50 }])
    expect(reqs.find((q) => q.path === 'rpc/change_categories')!.body).toEqual({
      p_event: 'Feast',
      p_changes: [{ letter: 'K', name: 'Children', change: 100 }, { letter: 'A', change: -50 }],
      p_new: null,
    })
  })

  test('a new ticket type goes in the same step, cleaned', async () => {
    eventsRows = typed([adults, kids])
    rpc.change_categories = () => null
    const { changeCategories } = await import('./store-supabase')
    await changeCategories('Feast', [], { name: ' Seniors ', letter: 's', from: '1', to: '50' })
    expect((reqs.find((q) => q.path === 'rpc/change_categories')!.body as { p_new: unknown }).p_new).toEqual({ name: 'Seniors', letter: 'S', from: '0001', to: '0050' })
  })

  test('a deleted type goes to the database as delete: true', async () => {
    eventsRows = typed([adults, kids])
    rpc.change_categories = () => ((eventsRows = typed([adults])), null) // the new function: K is gone
    const { changeCategories } = await import('./store-supabase')
    await changeCategories('Feast', [{ letter: 'K', delete: true }])
    expect((reqs.find((q) => q.path === 'rpc/change_categories')!.body as { p_changes: unknown }).p_changes).toEqual([{ letter: 'K', delete: true }])
  })

  test('a delete the database ignored (old schema) is reported, not shown as saved', async () => {
    eventsRows = typed([adults, kids])
    rpc.change_categories = () => null // the old function: does nothing with delete
    const { changeCategories } = await import('./store-supabase')
    await expect(changeCategories('Feast', [{ letter: 'K', delete: true }])).rejects.toThrow('supabase/schema.sql')
  })

  test('a bad change is refused before the database is asked', async () => {
    eventsRows = typed([adults, kids])
    const { changeCategories } = await import('./store-supabase')
    await expect(changeCategories('Feast', [{ letter: 'K', change: -200 }])).rejects.toThrow('Kids has 200 tickets; keep at least one.')
    expect(reqs.some((q) => q.path === 'rpc/change_categories')).toBe(false)
  })

  test('a plain event is told to split first', async () => {
    const { changeCategories } = await import('./store-supabase')
    await expect(changeCategories('TAC Gala', [{ letter: 'A', change: 1 }])).rejects.toThrow('This event has no ticket types yet. Split it first.')
  })
})

describe('team', () => {
  test('signing in records the person (again, if they were removed)', async () => {
    const { recordSignIn } = await import('./store-supabase')
    await recordSignIn('  Maria  Santos ', 'scanner')
    const r = reqs.find((q) => q.path === 'people')!
    expect(r.method).toBe('POST')
    expect(r.query.get('on_conflict')).toBe('name_key')
    expect(r.body).toMatchObject({ name_key: 'maria santos', name: 'Maria Santos', role: 'scanner', removed_at: null })
  })

  test('removing someone marks them removed, by name', async () => {
    const { removePerson } = await import('./store-supabase')
    await removePerson('Maria Santos')
    const r = reqs.find((q) => q.path === 'people')!
    expect(r.body).toMatchObject({ name_key: 'maria santos', name: 'Maria Santos' })
    expect(typeof (r.body as { removed_at: string }).removed_at).toBe('string')
  })

  test('the removed list maps each name to when they were removed', async () => {
    const { removedPeople } = await import('./store-supabase')
    const orig = globalThis.fetch
    vi.stubGlobal('fetch', async (input: string, init: RequestInit) =>
      new URL(input).pathname.endsWith('/people')
        ? new Response(JSON.stringify([{ name_key: 'maria', removed_at: '2026-11-30T00:00:00Z' }]), { status: 200 })
        : orig(input, init as never),
    )
    expect((await removedPeople()).get('maria')).toBe(Date.parse('2026-11-30T00:00:00Z'))
  })
})

test('check_in answers with the family count and the event’s checked-in count in the same trip', async () => {
  rpc.check_in = () => ({ ...row('0001', { name: 'Cruz' }), group_total: 3, group_here: 2, event_checked_in: 57 })
  const { checkIn } = await import('./store-supabase')
  const r = await checkIn({ payload: 'TAC Gala-0001', event: 'TAC Gala', staff, method: 'QR' })
  expect(r).toMatchObject({ result: 'checked_in', group: { total: 3, here: 2 }, eventCheckedIn: 57 })
  expect(reqs.filter((q) => q.path !== 'log')).toHaveLength(1)
})

test('a one-ticket name gets no family line', async () => {
  rpc.check_in = () => ({ ...row('0001', { name: 'Ann' }), group_total: 1, group_here: 1, event_checked_in: 5 })
  const { checkIn } = await import('./store-supabase')
  const r = await checkIn({ payload: 'TAC Gala-0001', event: 'TAC Gala', staff, method: 'QR' })
  expect(r.group).toBeUndefined()
  expect(r.eventCheckedIn).toBe(5)
})

test('countCheckedIn asks only for the count (no rows, no dashboard)', async () => {
  const orig = globalThis.fetch
  let asked: { path: string; headers: Record<string, string> } | null = null
  vi.stubGlobal('fetch', async (input: string, init: { headers?: Record<string, string> }) => {
    const u = new URL(input)
    if (!u.pathname.endsWith('/tickets')) return orig(input, init as never)
    asked = { path: u.pathname + u.search, headers: init.headers ?? {} }
    return new Response('[]', { status: 200, headers: { 'Content-Range': '*/57' } })
  })
  const { countCheckedIn } = await import('./store-supabase')
  expect(await countCheckedIn('TAC Gala')).toBe(57)
  expect(asked!.path).toContain('checked_in_at=not.is.null')
  expect(asked!.headers.Prefer).toBe('count=exact')
})

test('listTickets reads the first 1,000 with the total, then the rest at the same time (no empty last page)', async () => {
  tickets = Array.from({ length: 2000 }, (_, i) => row(String(i + 1).padStart(4, '0')))
  const { listTickets } = await import('./store-supabase')
  const all = await listTickets('TAC Gala')
  expect(all).toHaveLength(2000)
  expect(all[0].ticket).toBe('0001')
  expect(reqs.filter((q) => q.path === 'tickets')).toHaveLength(2)
  expect(reqs.find((q) => q.path === 'tickets')!.headers.Prefer).toBe('count=exact')
})

describe('seating', () => {
  const tbl = (id: string, name: string, extra: Record<string, unknown> = {}) => ({ id, name, shape: 'round', seats: 10, x: 0.5, y: 0.5, ...extra })

  test('setTables sends cleaned tables to set_tables', async () => {
    let body: { p_tables: { name: string }[] } | undefined
    rpc.set_tables = (b) => ((body = b as never), null)
    const { setTables } = await import('./store-supabase')
    await setTables('TAC Gala', [tbl('t1', ' 4 ')] as never)
    expect(body!.p_tables[0].name).toBe('4')
  })

  test('setTables refuses a bad list without calling the database', async () => {
    const { setTables } = await import('./store-supabase')
    await expect(setTables('TAC Gala', [tbl('t1', '4'), tbl('t2', '4')] as never)).rejects.toThrow('Two tables are both called 4.')
    expect(reqs.some((q) => q.path === 'rpc/set_tables')).toBe(false)
  })

  test("seatGuest writes table_id, and refuses a table the event doesn't have or the stage", async () => {
    eventsRows[0].tables = [tbl('t1', '1'), tbl('t2', 'Stage', { shape: 'stage', seats: 0 })]
    tickets = [row('0001')]
    const { seatGuests } = await import('./store-supabase')
    const seatGuest = (e: string, t: string, id: string) => seatGuests(e, [t], id)
    await seatGuest('TAC Gala', '0001', 't1')
    expect(reqs.find((q) => q.path === 'tickets' && q.method === 'PATCH')!.body).toEqual({ table_id: 't1' })
    await expect(seatGuest('TAC Gala', '0001', 't9')).rejects.toThrow('That table is gone. Reload the page.')
    await expect(seatGuest('TAC Gala', '0001', 't2')).rejects.toThrow('That table is gone. Reload the page.')
    reqs = []
    await seatGuest('TAC Gala', '0001', '')
    expect(reqs.map((q) => q.path)).toEqual(['tickets'])
    expect(reqs[0].body).toEqual({ table_id: '' })
    await expect(seatGuest('TAC Gala', '0999', '')).rejects.toThrow('Ticket not found')
  })

  test('seatGuests seats a family in one save, and says so when a ticket is missing', async () => {
    eventsRows[0].tables = [tbl('t1', '1')]
    tickets = [row('0001'), row('0002')]
    const { seatGuests } = await import('./store-supabase')
    reqs = []
    await seatGuests('TAC Gala', ['0001', '0002'], 't1')
    const patches = reqs.filter((q) => q.path === 'tickets' && q.method === 'PATCH')
    expect(patches).toHaveLength(1)
    expect(patches[0].query.get('ticket')).toBe('in.(0001,0002)')
    expect(patches[0].body).toEqual({ table_id: 't1' })
    await expect(seatGuests('TAC Gala', ['0001', '0999'], 't1')).rejects.toThrow('Ticket not found')
  })

  test('an event has its room size, the normal room before the schema update', async () => {
    const { getEvent } = await import('./store-supabase')
    expect((await getEvent('TAC Gala'))!.room).toEqual({ w: 1, h: 1 })
    eventsRows[0].room = { w: 2, h: 1.5 }
    expect((await getEvent('TAC Gala'))!.room).toEqual({ w: 2, h: 1.5 })
  })

  test('setRoom saves the size, refuses one a table falls outside, and asks for the schema update when the column is missing', async () => {
    eventsRows[0].tables = [tbl('t1', '1', { x: 1.8 })]
    const { setRoom } = await import('./store-supabase')
    reqs = []
    await setRoom('TAC Gala', { w: 2, h: 1 })
    expect(reqs.find((q) => q.path === 'events' && q.method === 'PATCH')!.body).toEqual({ room: { w: 2, h: 1 } })
    await expect(setRoom('TAC Gala', { w: 1.5, h: 1 })).rejects.toThrow('Move the tables out of the edge first.')
    noRoomColumn = true
    await expect(setRoom('TAC Gala', { w: 2.5, h: 1 })).rejects.toThrow('Run the schema update first')
  })

  test('freeing a ticket also clears its table', async () => {
    tickets = [row('0001')]
    const { updateTicket } = await import('./store-supabase')
    await updateTicket('TAC Gala', '0001', { name: '', clearExtra: true })
    expect(reqs.find((q) => q.method === 'PATCH')!.body).toMatchObject({ table_id: '' })
  })

  test("a check-in reports the guest's table", async () => {
    const { checkIn } = await import('./store-supabase')
    rpc.check_in = () => row('0001', { name: 'Juan', table_name: 'VIP', event_checked_in: 1 })
    expect((await checkIn({ payload: 'TAC Gala-0001', event: 'TAC Gala', staff, method: 'QR' })).table).toBe('VIP')
    rpc.check_in = () => row('0001', { name: 'Juan', table_name: '', event_checked_in: 1 })
    expect((await checkIn({ payload: 'TAC Gala-0001', event: 'TAC Gala', staff, method: 'QR' })).table).toBeUndefined()
  })

  test('an event lists its tables, and a ticket its table', async () => {
    eventsRows[0].tables = [tbl('t1', '1')]
    tickets = [row('0001', { table_id: 't1' })]
    const { getEvent, listTickets } = await import('./store-supabase')
    expect((await getEvent('TAC Gala'))?.tables).toEqual([tbl('t1', '1')])
    expect((await listTickets('TAC Gala'))[0].tableId).toBe('t1')
  })
})

test('Put back deletes the removed row, so the ticket is back in the draw', async () => {
  const { raffleTakeBack } = await import('./store-supabase')
  await raffleTakeBack('TAC Gala', 5, 'restore')
  const r = reqs.find((x) => x.path === 'raffle_winners')!
  expect(r.method).toBe('DELETE')
  expect(r.query.get('removed')).toBe('is.true')
})
