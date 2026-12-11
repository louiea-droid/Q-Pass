import 'server-only'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { EVENT_COOKIE } from './display'
import { SESSION_COOKIE, verifySession } from './session'
import { removedPeople } from './store-supabase'
import { cachedRemovals, isRemoved } from './team'
import type { Role, Staff } from './types'

export function sessionSecret(): string {
  const s = process.env.AUTH_SECRET
  if (!s || s.length < 32) throw new Error('AUTH_SECRET must be set to a random value of at least 32 characters')
  return s
}

/** People the super admin removed, checked at most once a minute per server (scans stay one database trip). */
export const removals = cachedRemovals(removedPeople)

/** Who is signed in. Once per request (cache): the admin layout and its page both ask. */
export const currentStaff = cache(async (): Promise<Staff | undefined> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  const staff = (token && verifySession(token, sessionSecret())) || undefined
  if (!staff || staff.owner) return staff
  return isRemoved(staff, await removals()) ? undefined : staff
})

export async function requireStaff(role: Role = 'scanner'): Promise<Staff> {
  const staff = await currentStaff()
  if (!staff) redirect('/signin')
  if (role === 'admin' && staff.role !== 'admin') redirect('/denied')
  return staff
}

/** The event an admin page shows: the one named in ?event=, else the one last shown or picked in this browser. */
export async function pickedEvent(searchParams: Promise<Record<string, string | string[] | undefined>>) {
  const { event } = await searchParams
  if (typeof event === 'string' && event) return event
  const saved = (await cookies()).get(EVENT_COOKIE)?.value
  try {
    return saved && decodeURIComponent(saved)
  } catch {
    return undefined
  }
}

/** The super admin only (signed in with SUPER_ADMIN_PASSCODE). */
export async function requireOwner(): Promise<Staff> {
  const staff = await requireStaff('admin')
  if (!staff.owner) redirect('/denied')
  return staff
}
