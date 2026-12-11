'use server'

import { removals, requireOwner, requireStaff } from '@/lib/guard'
import { personKey } from '@/lib/team'
import { parseGuestCsv, planImport } from '@/lib/csv'
import { columnsProblem } from '@/lib/columns'
import type { TypeChange } from '@/lib/categories'
import { planGive } from '@/lib/groups'
import { normalizeTicket } from '@/lib/qr'
import { addCategory, addTickets, changeCategories, removeTickets, checkIn, createEvent, deleteEvent, getEvent, giveTicket, listTickets, raffleDraw, raffleTakeBack, frameRaffleImage, removePerson, saveTheme, seatGuests, setColumns, setRaffleBackground, setRaffleColors, setRoom, setTables, SETTINGS_TAG, saveAppSettings, setLogo, undoCheckIn, updateEvent, updateTicket, uploadRaffleImage } from '@/lib/store'
import { revalidateTag } from 'next/cache'
import { cleanColors, cleanFraming, cleanPick, type RaffleBg } from '@/lib/raffleBg'
import { cleanTheme } from '@/lib/theme'
import { cleanSettings } from '@/lib/settings'
import type { Category, EventInfo, Room, ScanOutcome, SeatTable } from '@/lib/types'

// Door scans go through /api/scan (a plain request the phone can cancel), not a server action.

export type ActionResult = { error?: string }

/** Production hides thrown server-action messages, so return them for the UI to show. */
async function attempt(fn: () => Promise<void>): Promise<ActionResult> {
  try {
    await fn()
    return {}
  } catch (e) {
    return { error: (e as Error).message || 'Something went wrong. Try again.' }
  }
}

async function requireOpenEvent(event: string): Promise<EventInfo> {
  const e = await getEvent(event)
  if (!e) throw new Error('Event not found')
  if (e.status === 'closed') throw new Error('This event is closed. Reopen it on the Events page to make changes.')
  return e
}

export async function updateTicketAction(
  event: string,
  ticket: string,
  patch: { name?: string; info?: string; notes?: string; extra?: Record<string, string>; clearExtra?: boolean },
): Promise<ActionResult> {
  await requireStaff('admin')
  return attempt(async () => {
    if (patch.extra && Object.values(patch.extra).some((v) => typeof v !== 'string')) throw new Error('Column values must be text.')
    await requireOpenEvent(event)
    await updateTicket(event, ticket, {
      ...(patch.name !== undefined && { name: patch.name.trim() }),
      ...(patch.info !== undefined && { info: patch.info.trim() }),
      ...(patch.notes !== undefined && { notes: patch.notes.trim() }),
      ...(patch.extra && { extra: Object.fromEntries(Object.entries(patch.extra).map(([k, v]) => [k, v.trim()])) }),
      ...(patch.clearExtra && { clearExtra: true }),
    })
  })
}

export async function manualCheckInAction(event: string, ticket: string): Promise<ScanOutcome> {
  const staff = await requireStaff('admin')
  return checkIn({ payload: null, event, ticket, staff, method: 'manual' })
}

export async function undoCheckInAction(event: string, ticket: string): Promise<ActionResult> {
  const staff = await requireStaff('admin')
  return attempt(async () => {
    await requireOpenEvent(event)
    await undoCheckIn(event, ticket, staff)
  })
}

export async function createEventAction(e: EventInfo): Promise<ActionResult> {
  await requireStaff('admin')
  return attempt(() => createEvent({ ...e, name: e.name.trim(), status: 'open' }))
}

/** Adds a ticket category. On a plain event, `existing` names the tickets it already has (they become A0001…). */
export async function addCategoryAction(event: string, category: Category, existing?: { name: string; letter: string }): Promise<ActionResult> {
  await requireStaff('admin')
  return attempt(async () => {
    await requireOpenEvent(event)
    await addCategory(event, category, existing)
  })
}

/**
 * `change` = tickets to add (+) or remove (−) at the end. The name and first ticket are locked.
 * `patch.columns` replaces the extra guest columns; the values of a column left out are deleted.
 * `types` (events with ticket types): renames, adds/removes tickets per type, and a new type, in one database step.
 */
export async function updateEventAction(
  name: string,
  patch: Partial<Omit<EventInfo, 'name'>>,
  change = 0,
  types?: { changes: TypeChange[]; added?: Category },
): Promise<ActionResult & { lastTicket?: string }> {
  await requireStaff('admin')
  const { date, venue, details, status, columns } = patch
  const typesChanged = !!types && (types.changes.length > 0 || !!types.added)
  try {
    // A bad column name stops the save before tickets change; the columns themselves are saved after the
    // ticket change, so a refused add/remove leaves them (and their values) as they were.
    // Removing a column deletes guests' values, and changing ticket types adds or removes tickets:
    // a closed event otherwise keeps both as they are.
    const open = columns || typesChanged ? await requireOpenEvent(name) : undefined
    const columnProblem = columns && columnsProblem(columns, open?.columns)
    if (columnProblem) throw new Error(columnProblem)
    if (typesChanged) await changeCategories(name, types!.changes, types!.added)
    const lastTicket = change > 0 ? await addTickets(name, change) : change < 0 ? await removeTickets(name, -change) : undefined
    if (columns) await setColumns(name, columns, open?.columns)
    await updateEvent(name, { date, venue, details, status })
    return { lastTicket }
  } catch (e) {
    return { error: (e as Error).message || 'Something went wrong. Try again.' }
  }
}

/** Give the listed tickets (handed out at random) to one person or family. Refuses if any is someone else's. */
export async function giveTicketsAction(
  event: string,
  numbers: string[],
  name: string,
  info: string,
): Promise<ActionResult & { given?: string[] }> {
  await requireStaff('admin')
  const who = name.trim()
  const list = [...new Set(numbers.map(normalizeTicket))]
  if (!who) return { error: 'Type the name of the person receiving the tickets.' }
  if (!list.length || list.includes(null)) return { error: 'Type the ticket numbers, like 12, 57, 103 (or A12, K5).' }
  if (list.length > 50) return { error: 'Give up to 50 tickets at a time.' }
  try {
    await requireOpenEvent(event)
    const plan = planGive(await listTickets(event), list as string[], who)
    if (plan.missing.length) return { error: `This event has no ticket ${plan.missing.join(', ')}.` }
    if (plan.taken.length)
      return { error: `Already given: ${plan.taken.map((t) => `${t.ticket} (${t.name})`).join(', ')}. Pick other numbers.` }
    const ok = await Promise.all(plan.tickets.map((t) => giveTicket(event, t, who, info.trim())))
    const given = plan.tickets.filter((_, i) => ok[i])
    const lost = plan.tickets.filter((_, i) => !ok[i])
    if (lost.length)
      return {
        given, // these did go through; the table shows them
        error: `Someone else just gave ticket ${lost.join(', ')}.${given.length ? ` ${given.join(', ')} went to ${who}.` : ''} Reload the page to see who has it.`,
      }
    return { given }
  } catch (e) {
    return { error: (e as Error).message || 'Something went wrong. Try again.' }
  }
}

/** Puts names (and details/notes) from a CSV guest list onto this event's tickets. Blank cells keep what is there. */
export async function importGuestsAction(
  event: string,
  csv: string,
): Promise<ActionResult & { updated?: number; unknown?: string[]; unknownTables?: string[]; badLines?: number[] }> {
  await requireStaff('admin')
  try {
    const e = await requireOpenEvent(event)
    const { rows, badLines } = parseGuestCsv(csv, e.columns)
    if (rows.length > 5000) return { error: 'Import up to 5000 rows at a time.' }
    if (!rows.length) return { error: 'No rows with a ticket number were found. The first column should be the ticket number.' }
    const { patches, unknown, unknownTables } = planImport((await listTickets(event)).map((t) => t.ticket), rows, e.tables)
    // ponytail: 10 updates at a time, about 1 s per 100 rows. A bulk upsert is the upgrade if lists get big.
    for (let i = 0; i < patches.length; i += 10)
      await Promise.all(patches.slice(i, i + 10).map((p) => updateTicket(event, p.ticket, p.patch)))
    return { updated: patches.length, unknown, unknownTables, badLines }
  } catch (e) {
    return { error: (e as Error).message || 'Something went wrong. Try again.' }
  }
}

/** Deletes an event with its tickets, check-ins and scan log. `typed` must be the exact name (checked here too). */
export async function deleteEventAction(name: string, typed: string): Promise<ActionResult> {
  await requireStaff('admin')
  if (typed !== name) return { error: 'Type the event name exactly as shown to delete it.' }
  return attempt(async () => {
    if (!(await getEvent(name))) throw new Error('Event not found')
    await deleteEvent(name)
  })
}

/** Super admin: takes someone off the Team list and the Desk's per-volunteer list, and signs them out (within a minute elsewhere). */
export async function removePersonAction(name: string): Promise<ActionResult> {
  const me = await requireOwner()
  return attempt(async () => {
    if (!name.trim()) throw new Error('No name to remove.')
    if (personKey(name) === personKey(me.name)) throw new Error('You can’t remove yourself.')
    await removePerson(name)
    removals.clear() // this server signs them out at once; others within a minute
  })
}

const RELOAD = 'Something went wrong. Reload the page and try again.'

/** Saves an event's whole floor plan. Guests at a table that's left out go back to not seated. Works on closed events too. */
export async function saveTablesAction(event: string, tables: SeatTable[]): Promise<ActionResult> {
  await requireStaff('admin')
  if (!Array.isArray(tables) || tables.some((t) => typeof t !== 'object' || t === null || Array.isArray(t))) return { error: RELOAD }
  return attempt(() => setTables(event, tables.map(({ id, name, shape, seats, x, y, angle }) => ({ id, name, shape, seats, x, y, angle }))))
}

/** Saves the floor plan's size (Extend right / down, Shrink). Works on closed events too. */
export async function saveRoomAction(event: string, room: Room): Promise<ActionResult> {
  await requireStaff('admin')
  if (typeof room !== 'object' || room === null || Array.isArray(room) || !Number.isFinite(room.w) || !Number.isFinite(room.h)) return { error: RELOAD }
  return attempt(() => setRoom(event, { w: room.w, h: room.h }))
}

/** Seats one guest, or a family (their tickets), at a table ('' unseats). Works on closed events too. */
export async function seatGuestAction(event: string, tickets: string[], tableId: string): Promise<ActionResult> {
  await requireStaff('admin')
  if (typeof tableId !== 'string' || !Array.isArray(tickets) || !tickets.length || tickets.length > 50 || tickets.some((t) => typeof t !== 'string')) return { error: RELOAD }
  return attempt(() => seatGuests(event, tickets, tableId))
}

/** Raffle: draws a winner from the checked-in tickets. `redraw`: a winner whose ticket goes back in the draw first. Works on closed events too. */
export async function drawWinnerAction(event: string, showName: boolean, redraw?: number): Promise<ActionResult> {
  const staff = await requireStaff('admin')
  if (typeof showName !== 'boolean' || (redraw !== undefined && !Number.isSafeInteger(redraw))) return { error: RELOAD }
  return attempt(async () => {
    if (!(await raffleDraw(event, showName, staff.name, redraw))) throw new Error('Everyone in the draw has already won.')
  })
}

/** Raffle: Undo puts the winner's ticket back in the draw; Remove takes it out of the raffle; Restore puts a removed one back in the draw. */
export async function takeBackWinnerAction(event: string, id: number, how: 'undo' | 'remove' | 'restore'): Promise<ActionResult> {
  await requireStaff('admin')
  if (!Number.isSafeInteger(id) || !['undo', 'remove', 'restore'].includes(how)) return { error: RELOAD }
  return attempt(() => raffleTakeBack(event, id, how))
}

/** Raffle display background: a color or pattern from the picker, null for the built-in look,
 *  or new framing (zoom, position, fit) for the image already uploaded. */
export async function setRaffleBackgroundAction(event: string, pick: unknown): Promise<ActionResult> {
  await requireStaff('admin')
  const p = pick as RaffleBg | null
  if (p?.kind === 'image') return attempt(() => frameRaffleImage(event, cleanFraming(p.framing)))
  return attempt(async () => setRaffleBackground(event, cleanPick(pick)))
}

/** Raffle display background: the admin's own image, already shrunk by the browser (form field "image"). */
export async function uploadRaffleBackgroundAction(event: string, form: FormData): Promise<ActionResult> {
  await requireStaff('admin')
  return attempt(async () => {
    const file = form.get('image')
    if (!(file instanceof Blob) || !/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Choose a JPG, PNG or WebP image.')
    if (file.size > 4 * 1024 * 1024) throw new Error('That image is too big. Choose a smaller one.')
    if (!(await getEvent(event))) throw new Error('Event not found')
    let framing: unknown
    try {
      framing = JSON.parse(String(form.get('framing') ?? '{}'))
    } catch {}
    await setRaffleBackground(event, { ...(await uploadRaffleImage(file)), framing: cleanFraming(framing) } as RaffleBg)
  })
}

/** Settings: the color theme for everyone. Super admin only. */
export async function saveThemeAction(theme: unknown): Promise<ActionResult> {
  await requireOwner()
  const clean = cleanTheme(theme)
  if (!clean) return { error: RELOAD }
  return attempt(async () => {
    await saveTheme(clean)
    revalidateTag(SETTINGS_TAG, { expire: 0 })
  })
}

/** Raffle display colors: text, number tiles and numbers; any left out follow the app theme. */
export async function setRaffleColorsAction(event: string, colors: unknown): Promise<ActionResult> {
  await requireStaff('admin')
  return attempt(() => setRaffleColors(event, cleanColors(colors)))
}

/** Settings: door and raffle defaults (any admin); church name, font and text size (super admin only, kept as saved for others). */
export async function saveAppSettingsAction(settings: unknown): Promise<ActionResult> {
  const staff = await requireStaff('admin')
  return attempt(async () => {
    await saveAppSettings(cleanSettings(settings), !staff.owner)
    revalidateTag(SETTINGS_TAG, { expire: 0 })
  })
}

/** Settings: the church logo, already shrunk by the browser (form field "image"); no file removes it. Super admin only. */
export async function setLogoAction(form: FormData | null): Promise<ActionResult> {
  await requireOwner()
  return attempt(async () => {
    const file = form?.get('image') ?? null
    if (file !== null && (!(file instanceof Blob) || !/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 1024 * 1024)) {
      throw new Error('Choose a JPG, PNG or WebP image under 1 MB.')
    }
    await setLogo(file)
    revalidateTag(SETTINGS_TAG, { expire: 0 })
  })
}
