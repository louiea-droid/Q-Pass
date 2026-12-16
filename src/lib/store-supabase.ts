import 'server-only'
import { decideCheckIn, notEventDay } from './checkin'
import { groupKey } from './groups'
import { MAX_TICKETS, isValidEventName, normalizeTicket, parsePayload, ticketRange } from './qr'
import { categoryProblem, compareTickets, typeChangesProblem, type TypeChange } from './categories'
import { cleanColumns, columnsProblem } from './columns'
import { cleanTables, roomOf, tablesProblem } from './seating'
import type { Category, EventInfo, GuestColumn, LogEntry, LogResult, RaffleState, Role, Room, ScanOutcome, SeatTable, Staff, Ticket } from './types'
import { personKey } from './team'
import type { Framing, RaffleBg, RaffleColors } from './raffleBg'
import { cleanTheme, type Theme } from './theme'
import { cleanSettings, type AppSettings } from './settings'

// Supabase (Postgres) store, talking to its REST API with the server-only service_role key.
// Schema and the check_in / dashboard functions: supabase/schema.sql.

type Row = Record<string, unknown>

function creds() {
  // Accept the base URL or the ".../rest/v1/" form the Supabase dashboard's Copy button gives.
  const url = process.env.SUPABASE_URL?.trim().replace(/\/(rest\/v1)?\/?$/, '')
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set')
  // Legacy service_role keys are JWTs and also go in Authorization; new sb_secret_ keys must not.
  return { url, headers: { apikey: key, ...(!key.startsWith('sb_') && { Authorization: `Bearer ${key}` }) } }
}

async function sb<T>(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const { url, headers } = creds()
  const res = await fetch(`${url}/rest/v1/${path}`, {
    method: init.method ?? 'GET',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
      ...init.headers,
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: 'no-store',
  })
  const text = await res.text()
  let data
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    // Not JSON: Supabase's gateway answered instead of the database (project paused, restarting or down).
    throw new Error(
      `Supabase isn’t responding (error ${res.status}). Open your project at supabase.com: if it says Paused, click Restore; otherwise restart it from Project Settings.`,
    )
  }
  if (!res.ok) {
    if (data?.code === '23505') throw new Error('Duplicate')
    throw new Error(data?.message ?? `Database error (${res.status})`)
  }
  return { data: data as T, range: res.headers.get('Content-Range') }
}

const q = encodeURIComponent

export async function ensureSchema(): Promise<void> {
  await sb('events?select=name&limit=1') // checks the connection; tables come from supabase/schema.sql
}

const toEvent = (r: Row): EventInfo => ({
  name: String(r.name), date: String(r.date ?? ''), venue: String(r.venue ?? ''), details: String(r.details ?? ''),
  ticketFrom: String(r.ticket_from), ticketTo: String(r.ticket_to), status: r.status === 'closed' ? 'closed' : 'open',
  categories: Array.isArray(r.categories) ? (r.categories as Category[]) : [],
  tables: Array.isArray(r.tables) ? (r.tables as SeatTable[]) : [],
  room: roomOf(r.room),
  columns: Array.isArray(r.columns) ? (r.columns as GuestColumn[]) : [],
})

/** Trimmed name, upper-case letter, numbers written like ticket numbers (1 → "0001"). Call after categoryProblem. */
const cleanCategory = (c: Category): Category => ({
  name: c.name.trim(), letter: c.letter.trim().toUpperCase(), from: normalizeTicket(c.from)!, to: normalizeTicket(c.to)!,
})

/** Validates a whole list of categories in order; returns them cleaned. Throws the first problem, in words for the admin. */
function checkCategories(list: Category[]): Category[] {
  const out: Category[] = []
  for (const raw of list) {
    const problem = categoryProblem(out, { ...raw, name: raw.name.trim(), letter: raw.letter.trim().toUpperCase() })
    if (problem) throw new Error(problem)
    out.push(cleanCategory(raw))
  }
  const total = out.reduce((n, c) => n + Number(c.to) - Number(c.from) + 1, 0)
  if (total > MAX_TICKETS) throw new Error(`An event can have up to ${MAX_TICKETS.toLocaleString('en')} tickets.`)
  return out
}

const noCategories = (e: EventInfo) => {
  if (e.categories.length) throw new Error('This event has ticket types; add a ticket type instead.')
}

export async function listEvents(): Promise<EventInfo[]> {
  return (await sb<Row[]>('events?select=*&order=created_at')).data.map(toEvent)
}
export async function getEvent(name: string): Promise<EventInfo | undefined> {
  const { data } = await sb<Row[]>(`events?select=*&name=eq.${q(name)}`)
  return data[0] ? toEvent(data[0]) : undefined
}

export async function createEvent(e: EventInfo): Promise<void> {
  const name = e.name.trim()
  if (!isValidEventName(name)) throw new Error('Event name: letters, numbers, spaces and dashes only, up to 40 characters.')
  // `?? []`: a page loaded before ticket types or columns existed sends neither.
  const categories = e.categories?.length ? checkCategories(e.categories) : []
  const columns = checkColumns(e.columns ?? [])
  // With categories, the event's range spans them all (shown nowhere; kept so the column stays filled).
  // A plain range is numbers only: "A1" would make lettered ids no plain event can have.
  const plain = (v: string) => (/^\s*\d+\s*$/.test(v) ? normalizeTicket(v) : null)
  const nums = categories.flatMap((c) => [Number(c.from), Number(c.to)])
  const from = categories.length ? normalizeTicket(Math.min(...nums)) : plain(e.ticketFrom)
  const to = categories.length ? normalizeTicket(Math.max(...nums)) : plain(e.ticketTo)
  if (!from || !to || Number(from) > Number(to)) throw new Error('Ticket range must be two whole numbers (up to 9 digits), first ≤ last.')
  if (!categories.length && Number(to) - Number(from) + 1 > MAX_TICKETS)
    throw new Error(`An event can have up to ${MAX_TICKETS.toLocaleString('en')} tickets.`)
  try {
    await sb('events', {
      method: 'POST', headers: { Prefer: 'return=minimal' },
      body: {
        name, date: e.date, venue: e.venue, details: e.details, ticket_from: from, ticket_to: to, status: 'open',
        ...(categories.length && { categories }),
        ...(columns.length && { columns }),
      },
    })
  } catch (err) {
    throw (err as Error).message === 'Duplicate' ? new Error('An event with that name already exists.') : err
  }
  const ids = categories.length ? categories.flatMap((c) => ticketRange(c.from, c.to, c.letter)) : ticketRange(from, to)
  await sb('tickets', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: ids.map((ticket) => ({ event: name, ticket })) })
}

/**
 * Adds a ticket category and creates its tickets. On a plain event, `existing` names the tickets it already has
 * (e.g. Adults · A): in the same database step they are renamed 0001 → A0001, keeping names and check-ins.
 */
export async function addCategory(name: string, category: Category, existing?: { name: string; letter: string }): Promise<void> {
  const e = await getEvent(name)
  if (!e) throw new Error('Event not found')
  let current = e.categories
  let renamed: Category | null = null
  if (!current.length) {
    if (!existing) throw new Error('Name the tickets this event already has first.')
    renamed = checkCategories([{ ...existing, from: e.ticketFrom, to: e.ticketTo }])[0]
    current = [renamed]
  } else if (existing) throw new Error('This event already has ticket types.')
  const added = checkCategories([...current, category]).at(-1)!
  await sb('rpc/add_category', { method: 'POST', body: { p_event: name, p_category: added, p_existing: renamed } })
}

/**
 * Edit details on an event with ticket types: renames types, adds or removes tickets at the end of each, and adds a
 * new type, all in one database step (change_categories), which also refuses to remove tickets that are given or used.
 */
export async function changeCategories(name: string, changes: TypeChange[], added?: Category): Promise<void> {
  const e = await getEvent(name)
  if (!e) throw new Error('Event not found')
  if (!e.categories.length) throw new Error('This event has no ticket types yet. Split it first.')
  // Trim and capitalise before checking, so "s" is the letter S.
  const fresh = added && { ...added, name: added.name.trim(), letter: added.letter.trim().toUpperCase(), from: added.from.trim(), to: added.to.trim() }
  const problem = typeChangesProblem(e.categories, changes, fresh)
  if (problem) throw new Error(problem)
  const clean = changes.map((ch) =>
    ch.delete
      ? { letter: ch.letter, delete: true }
      : {
          letter: ch.letter,
          ...(ch.name !== undefined && { name: ch.name.trim() }),
          ...(ch.change && { change: ch.change }),
        },
  )
  await sb('rpc/change_categories', {
    method: 'POST',
    body: { p_event: name, p_changes: clean, p_new: fresh ? cleanCategory(fresh) : null },
  })
  // The database function from before deleting types existed ignores `delete` and still succeeds: say so, don't show "saved".
  const deleted = changes.filter((ch) => ch.delete).map((ch) => ch.letter)
  if (deleted.length && (await getEvent(name))?.categories.some((c) => deleted.includes(c.letter) && c.letter !== fresh?.letter))
    throw new Error('The ticket type wasn’t deleted: the database needs the latest update. Run supabase/schema.sql in the Supabase SQL Editor, then try again.')
}

/** Adds `count` tickets after the event's last one. Returns the new last ticket number. */
export async function addTickets(name: string, count: number): Promise<string> {
  const e = await getEvent(name)
  if (!e) throw new Error('Event not found')
  noCategories(e)
  if (!Number.isInteger(count) || count < 1) throw new Error('Type how many tickets to add, like 50.')
  const to = normalizeTicket(Number(e.ticketTo) + count)
  if (!to) throw new Error('That goes past the biggest ticket number (9 digits).')
  const total = Number(to) - Number(e.ticketFrom) + 1
  if (total > MAX_TICKETS)
    throw new Error(`An event can have up to ${MAX_TICKETS.toLocaleString('en')} tickets. This one has ${(total - count).toLocaleString('en')}.`)
  const added = ticketRange(String(Number(e.ticketTo) + 1), to)
  // Tickets first, then the range: if the second step fails, saving again just skips the tickets already there.
  await sb('tickets', {
    method: 'POST', headers: { Prefer: 'return=minimal,resolution=ignore-duplicates' },
    body: added.map((ticket) => ({ event: name, ticket })),
  })
  await sb(`events?name=eq.${q(name)}`, { method: 'PATCH', body: { ticket_to: to }, headers: { Prefer: 'return=minimal' } })
  return to
}

/** Removes the last `count` tickets, only if none of them has a name or a check-in. Returns the new last ticket number. */
export async function removeTickets(name: string, count: number): Promise<string> {
  const e = await getEvent(name)
  if (!e) throw new Error('Event not found')
  noCategories(e)
  if (!Number.isInteger(count) || count < 1) throw new Error('Type how many tickets to remove, like 50.')
  const to = Number(e.ticketTo) - count
  if (to < Number(e.ticketFrom)) throw new Error(`This event has ${(Number(e.ticketTo) - Number(e.ticketFrom) + 1).toLocaleString('en')} tickets; keep at least one.`)
  const gone = ticketRange(String(to + 1), e.ticketTo)
  const goneSet = new Set(gone)
  const used = (await listTickets(name)).filter((t) => goneSet.has(t.ticket) && (t.name.trim() || t.checkedInAt)).map((t) => t.ticket)
  if (used.length)
    throw new Error(
      `Can’t remove: ${used.slice(0, 5).join(', ')}${used.length > 5 ? ` and ${used.length - 5} more` : ''} ${used.length === 1 ? 'is' : 'are'} given or checked in. Clear ${used.length === 1 ? 'it' : 'them'} first, or remove fewer.`,
    )
  // Only still-unused rows are deleted, so a ticket given out a moment ago survives.
  // ponytail: that ticket then sits past the new last number (still scans, missing from the QR page); rare enough to leave.
  for (let i = 0; i < gone.length; i += 200)
    await sb(`tickets?event=eq.${q(name)}&ticket=in.(${gone.slice(i, i + 200).join(',')})&name=eq.&checked_in_at=is.null`, { method: 'DELETE' })
  const last = String(to).padStart(4, '0')
  await sb(`events?name=eq.${q(name)}`, { method: 'PATCH', body: { ticket_to: last }, headers: { Prefer: 'return=minimal' } })
  return last
}

export async function updateEvent(name: string, patch: Partial<Omit<EventInfo, 'name'>>): Promise<void> {
  const body = Object.fromEntries(
    Object.entries({ date: patch.date, venue: patch.venue, details: patch.details, status: patch.status }).filter(([, v]) => v !== undefined),
  )
  await sb(`events?name=eq.${q(name)}`, { method: 'PATCH', body, headers: { Prefer: 'return=minimal' } })
}

/** Checked, trimmed extra columns; throws the problem in words for the admin. */
function checkColumns(columns: GuestColumn[], saved: GuestColumn[] = []): GuestColumn[] {
  const problem = columnsProblem(columns, saved)
  if (problem) throw new Error(problem)
  return cleanColumns(columns)
}

/** Saves the event's extra columns; values of columns left out are deleted in the same step (set_columns). */
export async function setColumns(event: string, columns: GuestColumn[], saved: GuestColumn[] = []): Promise<void> {
  await sb('rpc/set_columns', { method: 'POST', body: { p_event: event, p_columns: checkColumns(columns, saved) } })
}

/** Saves the event's tables; guests seated at a removed table are unseated in the same step (set_tables). */
export async function setTables(event: string, tables: SeatTable[]): Promise<void> {
  const problem = tablesProblem(tables)
  if (problem) throw new Error(problem)
  await sb('rpc/set_tables', { method: 'POST', body: { p_event: event, p_tables: cleanTables(tables) } })
}

/** Saves the floor plan's size. Refused when a table would fall outside it; asks for the schema update before the room column exists. */
export async function setRoom(event: string, raw: Room): Promise<void> {
  const room = roomOf(raw)
  const e = await getEvent(event)
  if (!e) throw new Error('That event is gone. Reload the page.')
  if (e.tables.some((t) => t.x > room.w || t.y > room.h)) throw new Error('Move the tables out of the edge first.')
  try {
    await sb(`events?name=eq.${q(event)}`, { method: 'PATCH', body: { room } })
  } catch (err) {
    if (/room/.test(String((err as Error).message))) throw new Error('Run the schema update first (supabase/schema.sql in the Supabase SQL Editor).')
    throw err
  }
}

/** Seats guests at a table ('' unseats): one ticket, or a family's, in one save. The table must be one of the event's, and not the stage. */
export async function seatGuests(event: string, tickets: string[], tableId: string): Promise<void> {
  if (tableId && !(await getEvent(event))?.tables.some((t) => t.id === tableId && t.shape !== 'stage')) {
    throw new Error('That table is gone. Reload the page.')
  }
  const { data } = await sb<Row[]>(`tickets?event=eq.${q(event)}&ticket=in.(${tickets.map(q).join(',')})`, {
    method: 'PATCH', body: { table_id: tableId }, headers: { Prefer: 'return=representation' },
  })
  if ((data?.length ?? 0) < new Set(tickets).size) throw new Error('Ticket not found')
}

/** The event's check-ins, counted by the database (no rows sent back): the door's counter, polled by every phone. */
export async function countCheckedIn(event: string): Promise<number> {
  const { range } = await sb(`tickets?select=ticket&event=eq.${q(event)}&checked_in_at=not.is.null&limit=0`, {
    headers: { Prefer: 'count=exact' },
  })
  return Number(range?.split('/')[1] ?? 0)
}

/** Records a sign-in on the Team list; someone removed earlier is back on it. */
export async function recordSignIn(name: string, role: Role): Promise<void> {
  const clean = name.trim().replace(/\s+/g, ' ')
  await sb('people?on_conflict=name_key', {
    method: 'POST',
    headers: { Prefer: 'return=minimal,resolution=merge-duplicates' },
    body: { name_key: personKey(clean), name: clean, role, signed_in_at: new Date().toISOString(), removed_at: null },
  })
}

/** Takes someone off the Team list (and the Desk's per-volunteer list); their sessions end within a minute. */
export async function removePerson(name: string): Promise<void> {
  const clean = name.trim().replace(/\s+/g, ' ')
  // Upsert: someone on the Desk list may never have signed in since the Team list began.
  await sb('people?on_conflict=name_key', {
    method: 'POST',
    headers: { Prefer: 'return=minimal,resolution=merge-duplicates' },
    body: { name_key: personKey(clean), name: clean, removed_at: new Date().toISOString() },
  })
}

/** Removed people: name key → when they were removed (ms). */
export async function removedPeople(): Promise<Map<string, number>> {
  const { data } = await sb<Row[]>('people?select=name_key,removed_at&removed_at=not.is.null')
  return new Map((data ?? []).map((r) => [String(r.name_key), Date.parse(String(r.removed_at))]))
}

export type TeamMember = { name: string; role: Role | ''; lastActive: string }

/** Everyone on the Team list, most recently active first. Last active = latest sign-in or scan. */
export async function listTeam(): Promise<TeamMember[]> {
  const { data } = await sb<Row[]>('rpc/team_list', { method: 'POST', body: {} })
  return (data ?? []).map((r) => ({
    name: String(r.name),
    role: r.role === 'admin' || r.role === 'scanner' ? r.role : '',
    lastActive: r.last_active ? String(r.last_active) : '',
  }))
}

/** Deletes the event and everything under it: its scan log, then the event row (tickets cascade). */
export async function deleteEvent(name: string): Promise<void> {
  await sb(`log?event=eq.${q(name)}`, { method: 'DELETE' })
  await sb(`events?name=eq.${q(name)}`, { method: 'DELETE' })
}

const toTicket = (r: Row): Ticket => ({
  ticket: String(r.ticket), name: String(r.name ?? ''), info: String(r.info ?? ''), notes: String(r.notes ?? ''),
  extra: r.extra && typeof r.extra === 'object' ? (r.extra as Record<string, string>) : {},
  tableId: String(r.table_id ?? ''),
  checkedInAt: r.checked_in_at ? String(r.checked_in_at) : '', checkedInBy: String(r.checked_in_by ?? ''),
  method: r.method === 'QR' || r.method === 'manual' ? r.method : '',
})

/** Supabase returns at most 1,000 rows per request, so read in pages. */
export async function listTickets(event: string): Promise<Ticket[]> {
  const page = (from: number, count = false) =>
    sb<Row[]>(`tickets?select=*&event=eq.${q(event)}&order=ticket`, {
      headers: { 'Range-Unit': 'items', Range: `${from}-${from + 999}`, ...(count && { Prefer: 'count=exact' }) },
    })
  // The first page also brings the total ("0-999/1234"), so the rest are asked for at the same time.
  const first = await page(0, true)
  const total = Number(first.range?.split('/')[1]) || first.data.length
  const rest = await Promise.all(Array.from({ length: Math.ceil(total / 1000) - 1 }, (_, i) => page((i + 1) * 1000)))
  const out = [first, ...rest].flatMap((p) => p.data.map(toTicket))
  // The database sorts as text ("10000" before "9999"), so put them in number order here.
  return out.sort((a, b) => compareTickets(a.ticket, b.ticket))
}

/** An ilike pattern for a name, the way groupKey compares names: any case, any spacing between words. */
const likeName = (name: string) => groupKey(name).replace(/[\\%_]/g, '\\$&').replace(/ /g, '%')

/**
 * The tickets carrying this name, for the family count at the door: a few rows instead of the whole event.
 * `%` at the ends also catches names saved with stray spaces; the caller keeps exact matches (groupKey).
 */
export async function listByName(event: string, name: string): Promise<Ticket[]> {
  const { data } = await sb<Row[]>(`tickets?select=*&event=eq.${q(event)}&name=ilike.${q(`%${likeName(name)}%`)}`)
  return data.map(toTicket)
}

export type TicketPatch = Partial<Pick<Ticket, 'name' | 'info' | 'notes' | 'tableId'>> & { extra?: Record<string, string>; clearExtra?: boolean }

/**
 * Name, address, note and/or extra column values. Extra values are merged in (set_ticket_extra), so other columns are kept.
 * `clearExtra` empties every extra column: removing a guest, so the next one given the ticket doesn't inherit them.
 */
export async function updateTicket(event: string, ticket: string, patch: TicketPatch): Promise<void> {
  const { extra, clearExtra, tableId, ...other } = patch
  const rest = tableId === undefined ? other : { ...other, table_id: tableId }
  const base = clearExtra ? { ...rest, extra: {}, table_id: '' } : rest
  if (Object.keys(base).length) {
    const { data } = await sb<Row[]>(`tickets?event=eq.${q(event)}&ticket=eq.${q(ticket)}`, {
      method: 'PATCH', body: base, headers: { Prefer: 'return=representation' },
    })
    if (!data?.length) throw new Error('Ticket not found')
  }
  if (extra && Object.keys(extra).length) {
    const { data } = await sb<boolean>('rpc/set_ticket_extra', { method: 'POST', body: { p_event: event, p_ticket: ticket, p_values: extra } })
    if (!data) throw new Error('Ticket not found')
  }
}

/**
 * Puts `name` on a ticket only if it is still free or already that person's (any case), in one step, so two admins
 * giving the same ticket at once can't both succeed. False when someone else got it first.
 */
export async function giveTicket(event: string, ticket: string, name: string, info: string): Promise<boolean> {
  const freeFor = q(`(name.is.null,name.eq."",name.ilike."${likeName(name).replace(/[\\"]/g, '\\$&')}")`) // quoted for PostgREST
  const { data } = await sb<Row[]>(`tickets?event=eq.${q(event)}&ticket=eq.${q(ticket)}&or=${freeFor}`, {
    method: 'PATCH', body: { name, ...(info && { info }) }, headers: { Prefer: 'return=representation' },
  })
  return !!data?.length
}

async function log(event: string, ticket: string, result: LogResult, staff: Staff, method: 'QR' | 'manual') {
  await sb('log', {
    method: 'POST', headers: { Prefer: 'return=minimal' },
    body: { event, ticket, result, staff_name: staff.name, staff_role: staff.role, method },
  })
}

export async function checkIn(args: {
  payload: string | null
  event: string
  ticket?: string
  staff: Staff
  method: 'QR' | 'manual'
  /** Settings' "Only on the event's date", and when the phone made the scan (a scan saved offline arrives later). */
  eventDayOnly?: boolean
  scannedAt?: Date
}): Promise<ScanOutcome> {
  // The event's status is checked inside check_in (one trip per scan); until then treat it as open.
  const event: EventInfo = { name: args.event, status: 'open', date: '', venue: '', details: '', ticketFrom: '', ticketTo: '', categories: [], columns: [], tables: [] }
  let parsed = args.method === 'QR' ? parsePayload(args.payload ?? '', args.event) : null
  // "Fest-B-0001" read the old dashed way (Fest, ticket B0001) is really event "Fest-B"'s ticket if that event exists.
  // Only such codes pay for this lookup; every other scan stays one trip.
  if (parsed?.oldDash) {
    const named = `${parsed.event}-${parsed.ticket[0]}`
    if (await getEvent(named)) parsed = { event: named, ticket: parsed.ticket.slice(1) }
  }
  const scannedEvent = args.method === 'manual' ? event.name : (parsed?.event ?? null)
  const ticketNo = args.method === 'manual' ? args.ticket : parsed?.ticket
  const decide = (ticket: Ticket | undefined, e = event) =>
    decideCheckIn({ scannedEvent, event: e, ticket, now: new Date().toISOString(), staffName: args.staff.name, method: args.method }).outcome

  // Not a ticket, or another event's: no database needed to say so.
  const early = decide(ticketNo ? ({ ticket: ticketNo } as Ticket) : undefined)
  if (early.result !== 'checked_in' && early.result !== 'already_checked_in') {
    await log(event.name, ticketNo ?? '', early.result, args.staff, args.method).catch((e) => console.error('Log write failed', e))
    return early
  }
  // ponytail: one extra trip per scan, only while the switch is on; pass the date to check_in if the door gets slow.
  if (args.eventDayOnly) {
    const wrongDay = notEventDay((await getEvent(event.name))?.date ?? '', args.scannedAt ?? new Date())
    if (wrongDay) {
      await log(event.name, ticketNo ?? '', 'event_closed', args.staff, args.method).catch((e) => console.error('Log write failed', e))
      return { result: 'event_closed', message: wrongDay }
    }
  }

  // Atomic in the database: two phones can't both check in the same ticket.
  const { data } = await sb<Row | null>('rpc/check_in', {
    method: 'POST',
    body: { p_event: event.name, p_ticket: ticketNo, p_staff_name: args.staff.name, p_staff_role: args.staff.role, p_method: args.method },
  })
  // Deleted (e.g. a scan saved offline before the event was removed): answer red instead of throwing, so it is not retried forever.
  if (data?.blocked === 'missing') return { result: 'event_closed', message: 'This event was deleted' }
  if (data?.blocked === 'closed') return decide(undefined, { ...event, status: 'closed' })
  const outcome = decide(data ? toTicket(data) : undefined)
  // check_in also counts the name's tickets (a family) and the event's check-ins, so the door needs no second trip.
  // Before that schema update these are missing, and store.checkIn looks the family up as before.
  if (data && typeof data.event_checked_in === 'number') {
    outcome.eventCheckedIn = data.event_checked_in
    const total = Number(data.group_total ?? 0), here = Number(data.group_here ?? 0)
    if (total > 1) outcome.group = { total, here }
  }
  if (typeof data?.table_name === 'string' && data.table_name) outcome.table = data.table_name
  return outcome
}

export async function undoCheckIn(event: string, ticket: string, staff: Staff): Promise<void> {
  const { data } = await sb<Row[]>(`tickets?event=eq.${q(event)}&ticket=eq.${q(ticket)}`, {
    method: 'PATCH', body: { checked_in_at: null, checked_in_by: '', method: '' }, headers: { Prefer: 'return=representation' },
  })
  if (!data?.length) throw new Error('Ticket not found')
  await log(event, ticket, 'undone', staff, 'manual').catch((e) => console.error('Log write failed', e))
}

export async function getDashboard(event: string): Promise<{
  total: number
  named: number
  namedCheckedIn: number
  checkedIn: number
  perStaff: { name: string; count: number }[]
  recent: LogEntry[]
}> {
  return (await sb<Awaited<ReturnType<typeof getDashboard>>>('rpc/dashboard', { method: 'POST', body: { p_event: event } })).data
}

const RAFFLE_SCHEMA = 'The raffle needs the latest database update: run supabase/schema.sql in the Supabase SQL Editor.'
/** A missing raffle table or function means schema.sql hasn't been run since the raffle was added. */
const raffleCall = <T>(path: string, init?: Parameters<typeof sb>[1]) =>
  sb<T>(path, init).catch((e: Error) => {
    throw /raffle_(winners|draw|state)/.test(e.message) ? new Error(RAFFLE_SCHEMA) : e
  })

export async function raffleState(event: string): Promise<RaffleState> {
  return (await raffleCall<RaffleState>('rpc/raffle_state', { method: 'POST', body: { p_event: event } })).data
}

/** Draws a winner (after putting `redraw` back in the draw, if given). Null when nobody is left to draw. */
export async function raffleDraw(event: string, showName: boolean, staffName: string, redraw?: number): Promise<{ ticket: string } | null> {
  return (await raffleCall<{ ticket: string } | null>('rpc/raffle_draw', {
    method: 'POST', body: { p_event: event, p_show_name: showName, p_staff_name: staffName, p_redraw: redraw ?? null },
  })).data
}

const NEEDS_UPDATE = 'This needs the latest database update: run supabase/schema.sql in the Supabase SQL Editor.'

// Public Storage buckets (schema.sql): raffle backgrounds, and the church logo from Settings.
type Bucket = 'raffle-backgrounds' | 'branding'

/** Uploads an image to a public bucket under a new random name; returns its public address and path. */
async function uploadImage(bucket: Bucket, file: Blob): Promise<{ url: string; path: string }> {
  const { url, headers } = creds()
  const path = `${crypto.randomUUID()}.${file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'}`
  const res = await fetch(`${url}/storage/v1/object/${bucket}/${path}`, {
    method: 'POST', headers: { ...headers, 'Content-Type': file.type, 'Cache-Control': '31536000' }, body: file,
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(/bucket not found/i.test(text) ? NEEDS_UPDATE : `Couldn’t upload the image (error ${res.status}).`)
  }
  return { url: `${url}/storage/v1/object/public/${bucket}/${path}`, path }
}

/** Deletes an image that's no longer used. A file left behind only costs space, so a failure is ignored. */
async function deleteImage(bucket: Bucket, path: string) {
  const { url, headers } = creds()
  await fetch(`${url}/storage/v1/object/${bucket}`, {
    method: 'DELETE', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: [path] }),
  }).catch(() => {})
}

/** Sets an event's raffle background (null: the built-in look); an image it replaces is deleted from Storage. */
export async function setRaffleBackground(event: string, bg: RaffleBg | null): Promise<void> {
  const { data } = await sb<Row[]>(`events?name=eq.${q(event)}&select=raffle_bg`).catch((e: Error) => {
    throw /raffle_bg/.test(e.message) ? new Error(NEEDS_UPDATE) : e
  })
  if (!data?.length) throw new Error('Event not found')
  await sb(`events?name=eq.${q(event)}`, { method: 'PATCH', body: { raffle_bg: bg } })
  const old = data[0].raffle_bg as RaffleBg | null
  if (old?.kind === 'image' && !(bg?.kind === 'image' && bg.path === old.path)) await deleteImage('raffle-backgrounds', old.path)
}

/** Sets an event's raffle display colors (null: all follow the app theme). */
export async function setRaffleColors(event: string, colors: RaffleColors | null): Promise<void> {
  const { data } = await sb<Row[]>(`events?name=eq.${q(event)}&select=name`, {
    method: 'PATCH', body: { raffle_colors: colors }, headers: { Prefer: 'return=representation' },
  }).catch((e: Error) => {
    throw /raffle_colors/.test(e.message) ? new Error(NEEDS_UPDATE) : e
  })
  if (!data?.length) throw new Error('Event not found')
}

/** Moves or zooms the event's background image (no new upload). */
export async function frameRaffleImage(event: string, framing: Framing): Promise<void> {
  const { data } = await sb<Row[]>(`events?name=eq.${q(event)}&select=raffle_bg`)
  const bg = data?.[0]?.raffle_bg as RaffleBg | null | undefined
  if (bg?.kind !== 'image') throw new Error('The background was changed on another device. Close this and open Background again.')
  await sb(`events?name=eq.${q(event)}`, { method: 'PATCH', body: { raffle_bg: { ...bg, framing } } })
}

/** Uploads a raffle background image; returns the background that points at it. */
export async function uploadRaffleImage(file: Blob): Promise<RaffleBg> {
  return { kind: 'image', ...(await uploadImage('raffle-backgrounds', file)) }
}

/** The super admin's settings: the theme (null: the built-in look) and the rest (defaults until saved, or before schema.sql). */
export async function getSettings(): Promise<{ theme: Theme | null; app: AppSettings }> {
  const { data } = await sb<Row[]>('settings?key=in.(theme,app)&select=key,value')
  const value = (key: string) => data?.find((r) => r.key === key)?.value
  return { theme: cleanTheme(value('theme')), app: cleanSettings(value('app')) }
}

async function saveSetting(key: 'theme' | 'app', value: unknown) {
  await sb('settings', { method: 'POST', body: { key, value }, headers: { Prefer: 'resolution=merge-duplicates' } }).catch((e: Error) => {
    throw /settings/.test(e.message) ? new Error(NEEDS_UPDATE) : e
  })
}

export const saveTheme = (theme: Theme) => saveSetting('theme', theme)

/** Saves the settings form. The logo isn't part of it: it keeps the one saved (see setLogo). */
export async function saveAppSettings(app: AppSettings, keepLook = false): Promise<void> {
  const { app: saved } = await getSettings()
  const look = keepLook && { name: saved.name, font: saved.font, largeText: saved.largeText }
  await saveSetting('app', { ...app, ...look, logo: saved.logo })
}

/** Uploads a new church logo (file) or removes it (null); the old file is deleted. */
export async function setLogo(file: Blob | null): Promise<void> {
  const { app } = await getSettings()
  const logo = file && (await uploadImage('branding', file))
  await saveSetting('app', { ...app, logo })
  if (app.logo) await deleteImage('branding', app.logo.path)
}

/** Undo puts a winner's ticket back in the draw; remove takes it out of the raffle; restore puts a removed one back in the draw. */
export async function raffleTakeBack(event: string, id: number, how: 'undo' | 'remove' | 'restore'): Promise<void> {
  const { data } = await raffleCall<Row[]>(`raffle_winners?id=eq.${id}&event=eq.${q(event)}&removed=is.${how === 'restore'}`, {
    method: how === 'remove' ? 'PATCH' : 'DELETE',
    ...(how === 'remove' && { body: { removed: true } }),
    headers: { Prefer: 'return=representation' },
  })
  if (!data?.length) throw new Error('That draw was already changed on another device. Reload to see the latest.')
}
