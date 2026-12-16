import 'server-only'
import { unstable_cache } from 'next/cache'
import { groupCounts, groupKey } from './groups'
import * as db from './store-supabase'
import { DEFAULT_SETTINGS } from './settings'

// All data lives in Supabase (store-supabase.ts). This file adds what the door needs on top of a check-in.
export { ensureSchema, listEvents, getEvent, createEvent, addCategory, addTickets, removeTickets, updateEvent, deleteEvent, listTickets, updateTicket, setColumns, setTables, setRoom, seatGuests, changeCategories, recordSignIn, removePerson, removedPeople, listTeam, countCheckedIn, giveTicket, undoCheckIn, getDashboard, raffleState, raffleDraw, raffleTakeBack, setRaffleBackground, setRaffleColors, frameRaffleImage, uploadRaffleImage, saveTheme, saveAppSettings, setLogo } from './store-supabase'

export const checkIn: typeof db.checkIn = async (args) => {
  // Settings that can't be read count as the defaults (switch off), so they never stop the door.
  const { app } = await cachedSettings().catch(() => ({ app: DEFAULT_SETTINGS }))
  const outcome = await db.checkIn({ ...args, eventDayOnly: app.eventDayOnly })
  // Several tickets under one name (a family): tell the door how many of them are in.
  // check_in counts it already (eventCheckedIn set); before that schema update, look it up.
  if (outcome.eventCheckedIn === undefined && outcome.name && (outcome.result === 'checked_in' || outcome.result === 'already_checked_in')) {
    try {
      const g = groupCounts(await db.listByName(args.event, outcome.name)).get(groupKey(outcome.name))
      if (g && g.total > 1) outcome.group = g
    } catch (e) {
      console.error('Group lookup failed (check-in itself is saved)', e)
    }
  }
  return outcome
}

/** The super admin's settings (theme and the rest) for every page, kept between requests; saving clears this (SETTINGS_TAG).
 *  An error counts as the defaults and is tried again after 5 minutes, so a database hiccup (or a build without it) never breaks a page. */
export const SETTINGS_TAG = 'settings'
export const cachedSettings = unstable_cache(
  () => db.getSettings().catch(() => ({ theme: null, app: DEFAULT_SETTINGS })),
  ['settings'],
  { tags: [SETTINGS_TAG], revalidate: 300 },
)
