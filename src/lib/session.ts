import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Role, Staff } from './types'

export const SESSION_COOKIE = 'tac_session'
export const SESSION_MS = 12 * 3600_000

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function roleForPasscode(input: string, env: { SCANNER_PASSCODE?: string; ADMIN_PASSCODE?: string }): Role | null {
  const code = input.trim()
  if (!code) return null
  if (env.ADMIN_PASSCODE && same(code, env.ADMIN_PASSCODE)) return 'admin'
  if (env.SCANNER_PASSCODE && same(code, env.SCANNER_PASSCODE)) return 'scanner'
  return null
}

/** Like roleForPasscode, plus the super admin passcode: an admin who is also the owner (the Team page). */
export function accessForPasscode(
  input: string,
  env: { SCANNER_PASSCODE?: string; ADMIN_PASSCODE?: string; SUPER_ADMIN_PASSCODE?: string },
): { role: Role; owner?: true } | null {
  const code = input.trim()
  if (code && env.SUPER_ADMIN_PASSCODE && same(code, env.SUPER_ADMIN_PASSCODE)) return { role: 'admin', owner: true }
  const role = roleForPasscode(input, env)
  return role ? { role } : null
}

const sign = (body: string, secret: string) => createHmac('sha256', secret).update(body).digest('base64url')

export function signSession(s: { name: string; role: Role; owner?: true }, secret: string, now = Date.now()): string {
  const claims = { name: s.name, role: s.role, ...(s.owner && { owner: true }), iat: now, exp: now + SESSION_MS }
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url')
  return `${body}.${sign(body, secret)}`
}

export function verifySession(token: string, secret: string, now = Date.now()): Staff | null {
  const [body, sig] = token.split('.')
  if (!body || !sig || !same(sig, sign(body, secret))) return null
  try {
    const { name, role, owner, iat, exp } = JSON.parse(Buffer.from(body, 'base64url').toString())
    if (typeof exp !== 'number' || now > exp || (role !== 'admin' && role !== 'scanner') || typeof name !== 'string') return null
    // Sessions from before sign-in times were recorded have none: treat them as signed in when they'd started (exp − 12 h).
    return { name, role, ...(owner === true && role === 'admin' && { owner: true as const }), signedInAt: typeof iat === 'number' ? iat : exp - SESSION_MS }
  } catch {
    return null
  }
}
