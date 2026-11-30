'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { sessionSecret } from '@/lib/guard'
import { accessForPasscode, SESSION_COOKIE, SESSION_MS, signSession } from '@/lib/session'
import { recordSignIn } from '@/lib/store'

export async function signInAction(_prev: { error?: string; name?: string }, form: FormData): Promise<{ error?: string; name?: string }> {
  const name = String(form.get('name') ?? '').trim().slice(0, 60)
  if (!name) return { error: 'Type your name so check-ins show who scanned them.' }
  const { SCANNER_PASSCODE, ADMIN_PASSCODE, SUPER_ADMIN_PASSCODE } = process.env
  const access = accessForPasscode(String(form.get('passcode') ?? ''), { SCANNER_PASSCODE, ADMIN_PASSCODE, SUPER_ADMIN_PASSCODE })
  if (!access) {
    await new Promise((r) => setTimeout(r, 1000)) // slows down guessing
    return { error: 'That passcode isn’t right. Ask an admin for the current one.', name }
  }
  const { role } = access
  // On the Team list (back on it, if they were removed). A database hiccup mustn't stop anyone signing in.
  await recordSignIn(name, role).catch((e) => console.error('Team list: sign-in not recorded', e))
  ;(await cookies()).set(SESSION_COOKIE, signSession({ name, ...access }, sessionSecret()), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MS / 1000,
  })
  redirect(role === 'admin' ? '/admin' : '/scan')
}

export async function signOutAction() {
  ;(await cookies()).delete(SESSION_COOKIE)
  redirect('/signin')
}
