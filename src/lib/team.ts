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
 * The removed list, fetched at most once per `ttl` per server, so page loads and scans don't pay a database trip:
 * a removed person is signed out within about that time. Once a list is loaded, an expired one is still answered at once
 * and refreshed in the background, so a scan never waits on it. A failed fetch keeps the last list (no one is signed
 * out by a hiccup). `clear()` (after a removal on this server) makes the next call wait for a fresh list.
 */
export function cachedRemovals(fetch: () => Promise<Map<string, number>>, ttl = 60_000, now = Date.now) {
  let list = new Map<string, number>()
  let at = -Infinity
  let loaded = false
  let pending: Promise<Map<string, number>> | null = null
  const refresh = () =>
    (pending ??= fetch()
      .then((m) => {
        loaded = true
        return (list = m)
      })
      .catch(() => list)
      .finally(() => {
        at = now()
        pending = null
      }))
  const get = async () => {
    if (now() - at < ttl) return list
    const fresh = refresh()
    return loaded ? list : fresh
  }
  return Object.assign(get, {
    clear: () => {
      at = -Infinity
      loaded = false
    },
  })
}
