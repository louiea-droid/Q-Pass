'use client'

import { useActionState, useRef, useState, useSyncExternalStore } from 'react'
import { RECENT_NAMES_KEY, parseNames, removeName } from '@/lib/recentNames'
import Loading from '../Loading'
import { signInAction } from './actions'

// The names saved on this device (RememberName), read after hydration; 'storage' also covers another tab.
const CHANGED = 'qpass-recent-names'
const subscribe = (on: () => void) => {
  addEventListener('storage', on)
  addEventListener(CHANGED, on)
  return () => {
    removeEventListener('storage', on)
    removeEventListener(CHANGED, on)
  }
}
const readRaw = () => {
  try {
    return localStorage.getItem(RECENT_NAMES_KEY)
  } catch {
    return null
  }
}
function forget(names: string[], name: string) {
  try {
    localStorage.setItem(RECENT_NAMES_KEY, JSON.stringify(removeName(names, name)))
  } catch {}
  dispatchEvent(new Event(CHANGED))
}

const field =
  'h-14 w-full rounded-xl border-[1.5px] border-line-strong bg-paper pr-4 pl-12 text-lg font-medium text-ink placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/30 focus:outline-none'
const icon = 'pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted'

export default function SignInForm() {
  const [state, action, pending] = useActionState(signInAction, {})
  const [show, setShow] = useState(false)
  const names = parseNames(useSyncExternalStore(subscribe, readRaw, () => null))
  // Who the "Welcome back" card shows: the newest name until another is picked; null = typing a name instead.
  const [picked, setPicked] = useState<string | null>()
  const passcodeField = useRef<HTMLInputElement>(null)
  const me = picked === null ? null : (names.find((n) => n === picked) ?? names[0] ?? null)
  function choose(name: string | null) {
    setPicked(name)
    // After the field swap renders: the passcode for a picked name, the name box for someone new.
    requestAnimationFrame(() => (name ? passcodeField.current : document.getElementById('signin-name'))?.focus())
  }
  return (
    <form action={action} className="flex flex-col gap-5">
      {/* Covers the wait while the passcode is checked and the desk or scanner loads. */}
      {pending && <Loading fullscreen label="Signing you in…" />}
      {me ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3.5 rounded-2xl border border-line-strong bg-paper py-3.5 pr-2 pl-3.5">
            <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-xl font-extrabold text-accent-ink uppercase">
              {[...me][0]}
            </span>
            <p className="min-w-0 flex-1">
              <span className="block truncate text-lg font-extrabold">{me}</span>
              <span className="block text-sm font-semibold text-muted">Welcome back. Type the passcode below.</span>
            </p>
            <button
              type="button"
              onClick={() => forget(names, me)}
              aria-label={`Forget ${me} on this device`}
              title="Forget this name on this device"
              className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted transition-colors hover:bg-soft hover:text-ink"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <input type="hidden" name="name" value={me} />
          <p className="flex flex-wrap items-center gap-x-1 text-[0.9375rem] font-semibold text-muted">
            Not {me}?
            {names
              .filter((n) => n !== me)
              .map((n) => (
                <button key={n} type="button" onClick={() => choose(n)} className="min-h-11 cursor-pointer px-1 font-bold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                  {n}
                </button>
              ))}
            <button type="button" onClick={() => choose(null)} className="min-h-11 cursor-pointer px-1 font-bold text-primary underline-offset-4 hover:underline">
              {names.length > 1 ? 'Someone else' : 'Type your name'}
            </button>
          </p>
        </div>
      ) : (
        <label className="flex flex-col gap-2 font-bold">
          Your name
          <span className="relative">
            <svg className={icon} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21a8 8 0 0 1 16 0" />
            </svg>
            <input id="signin-name" name="name" required autoComplete="name" maxLength={60} defaultValue={state.name} placeholder="e.g. Maria" className={field} />
          </span>
        </label>
      )}
      <label className="flex flex-col gap-2 font-bold">
        Passcode
        <span className="relative">
          <svg className={icon} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          <input
            ref={passcodeField}
            name="passcode"
            type={show ? 'text' : 'password'}
            required
            autoComplete="current-password"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="Team passcode"
            className={`${field} pr-14`}
          />
          {/* Passcodes are easy to mistype on a phone keyboard, so let people check what they typed. */}
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? 'Hide passcode' : 'Show passcode'}
            aria-pressed={show}
            className="absolute top-1/2 right-2 flex size-10 -translate-y-1/2 items-center justify-center rounded-lg text-muted transition-colors hover:bg-soft hover:text-ink"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
              {show && <path d="M3 3l18 18" />}
            </svg>
          </button>
        </span>
      </label>
      {state.error && (
        <p role="alert" className="rounded-xl bg-bad/10 px-3 py-2.5 text-[0.9375rem] font-semibold text-bad-text">
          {state.error}
        </p>
      )}
      <button
        disabled={pending}
        className="mt-1 flex h-14 items-center justify-center gap-2 rounded-2xl bg-accent text-lg font-bold text-accent-ink transition-colors duration-200 hover:bg-accent-hover disabled:opacity-60"
      >
        {pending ? 'Signing in…' : 'Start checking in'}
        {!pending && (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        )}
      </button>
    </form>
  )
}
