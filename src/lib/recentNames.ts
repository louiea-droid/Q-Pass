/** Names signed in on this device, newest first, offered as buttons on the sign-in page. Never the passcode. */
export const RECENT_NAMES_KEY = 'qpass-recent-names'
const MAX = 5

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export function parseNames(raw: string | null): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? '[]')
    return Array.isArray(v) ? v.filter((n): n is string => typeof n === 'string' && !!n.trim()).slice(0, MAX) : []
  } catch {
    return []
  }
}

export function addName(names: string[], name: string): string[] {
  const n = name.trim()
  return n ? [n, ...names.filter((x) => !same(x, n))].slice(0, MAX) : names
}

export const removeName = (names: string[], name: string) => names.filter((x) => !same(x, name))
