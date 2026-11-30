// The Team list: who has signed in. The super admin removes people to tidy it; removed people are signed out.
import type { Staff } from './types'

/** One person per name, whatever the capitals or spacing: "Maria Santos" scanning and at the desk is one person. */
export const personKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()

/** Removed after this session started (and not the super admin): signed out. Signing in again starts a newer session. */
export function isRemoved(staff: Staff, removed: Map<string, number>): boolean {
  if (staff.owner) return false
  const at = removed.get(personKey(staff.name))
  return at !== undefined && (staff.signedInAt ?? 0) <= at
}

/** The Desk's per-volunteer list without removed people (their check-ins still count in the totals). */
export const withoutRemoved = <T extends { name: string }>(rows: T[], removed: Map<string, number>) =>
  rows.filter((r) => !removed.has(personKey(r.name)))

/**
 * The removed list, fetched at most once per `ttl` per server, so every page load and scan doesn't pay a database trip:
 * a removed person is signed out within that time. A failed fetch keeps the last list (nobody is signed out by a hiccup).
 */
export function cachedRemovals(fetch: () => Promise<Map<string, number>>, ttl = 60_000, now = Date.now) {
  let list = new Map<string, number>()
  let at = -Infinity
  let pending: Promise<Map<string, number>> | null = null
  const get = async () => {
    if (now() - at < ttl) return list
    pending ??= fetch()
      .then((m) => (list = m))
      .catch(() => list)
      .finally(() => {
        at = now()
        pending = null
      })
    return pending
  }
  return Object.assign(get, { clear: () => void (at = -Infinity) })
}
