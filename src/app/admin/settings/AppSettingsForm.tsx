'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { saveAppSettingsAction, setLogoAction } from '@/app/actions'
import Logo from '@/app/Logo'
import { toast } from '@/app/toast'
import { FONTS, SPINS, type AppSettings } from '@/lib/settings'
import { shrink } from '@/lib/shrink'

const box = 'flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-5'
const input = 'h-11 w-full rounded-xl border border-line-strong bg-surface px-3 text-[0.9375rem] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring'
const ghost = 'flex h-10 cursor-pointer items-center rounded-xl border border-line-strong px-3 text-sm font-semibold transition-colors duration-200 hover:bg-soft disabled:cursor-default disabled:opacity-50'

/** An on/off row: the whole row is the switch. */
function Toggle({ on, set, label, hint }: { on: boolean; set(v: boolean): void; label: string; hint: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => set(!on)}
      className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-1 text-left transition-colors duration-200 hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors duration-200 motion-reduce:transition-none ${on ? 'bg-accent' : 'bg-line-strong'}`}>
        <span className={`absolute top-0.75 left-0.75 size-4.5 rounded-full bg-white shadow transition-transform duration-200 motion-reduce:transition-none ${on ? 'translate-x-4' : ''}`} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm leading-tight font-semibold">{label}</span>
        <span className="block text-xs leading-tight text-muted">{hint}</span>
      </span>
    </button>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  )
}

/** Settings below the theme: church name and logo, font, text size, the door and the raffle. One Save for all but the logo. */
export default function AppSettingsForm({ saved, owner }: { saved: AppSettings; owner: boolean }) {
  const router = useRouter()
  const [s, setS] = useState(saved)
  const [pending, setPending] = useState<'' | 'save' | 'logo'>('')
  const [error, setError] = useState('')
  const set = <K extends keyof AppSettings>(k: K, v: AppSettings[K]) => setS({ ...s, [k]: v })
  const changed = JSON.stringify({ ...s, logo: null }) !== JSON.stringify({ ...saved, logo: null })

  async function save() {
    setPending('save')
    setError('')
    const r = await saveAppSettingsAction(s)
    setPending('')
    if (r.error) return setError(r.error)
    toast('Settings saved for everyone')
    router.refresh()
  }

  async function logo(file: File | null) {
    setPending('logo')
    setError('')
    try {
      let form: FormData | null = null
      if (file) {
        form = new FormData()
        form.append('image', await shrink(file, 512, 'image/png'), 'logo.png')
      }
      const r = await setLogoAction(form)
      if (r.error) throw new Error(r.error)
      toast(file ? 'Logo saved' : 'Logo removed')
      router.refresh()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setPending('')
    }
  }

  return (
    <>
      {owner && (
      <div className={box}>
        <div>
          <h2 className="text-lg font-bold">Look</h2>
          <p className="text-sm text-muted">Your church’s name and logo, and how text looks across the app.</p>
        </div>
        <Field label="Church name" hint="Shown in place of “Q-Pass” at the top of every screen. Leave empty to keep Q-Pass.">
          <input className={input} value={s.name} maxLength={40} placeholder="Q-Pass" onChange={(e) => set('name', e.target.value)} />
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Logo</span>
          <div className="flex flex-wrap items-center gap-3">
            <Logo size={48} />
            <label className={`${ghost} focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring ${pending ? 'pointer-events-none opacity-50' : ''}`}>
              {pending === 'logo' ? 'Uploading…' : saved.logo ? 'Change logo' : 'Upload logo'}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={!!pending} onChange={(e) => e.target.files?.[0] && logo(e.target.files[0])} />
            </label>
            {saved.logo && (
              <button type="button" disabled={!!pending} onClick={() => logo(null)} className={ghost}>
                Use the Q-Pass logo
              </button>
            )}
          </div>
          <span className="text-xs text-muted">A square image works best; a PNG with a see-through background looks cleanest. It also shows on the raffle screen.</span>
        </div>
        <Field label="Font">
          <select className={input} value={s.font} onChange={(e) => set('font', e.target.value as AppSettings['font'])}>
            {FONTS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </Field>
        <p className="rounded-xl bg-soft p-3 text-[0.9375rem]" style={{ fontFamily: `var(--font-${s.font})` }}>
          Welcome! Ticket <strong>0057</strong>, Juan Dela Cruz, checked in.
        </p>
        <Toggle on={s.largeText} set={(v) => set('largeText', v)} label="Larger text" hint="Makes all text and buttons a little bigger, on every screen." />
      </div>
      )}

      <div className={box}>
        <div>
          <h2 className="text-lg font-bold">Door</h2>
          <p className="text-sm text-muted">How the scanner phones behave.</p>
        </div>
        <Toggle on={s.sound} set={(v) => set('sound', v)} label="Sound on scan" hint="A beep for a good scan, a double low tone for a problem." />
        <Toggle on={s.vibrate} set={(v) => set('vibrate', v)} label="Vibrate on scan" hint="A buzz on phones that can vibrate (most Android phones; iPhones can’t)." />
        <Toggle on={s.eventDayOnly} set={(v) => set('eventDayOnly', v)} label="Only on the event’s date" hint="Tickets check in only on the date set on their event (Philippine time). Events with no date are always open." />
        <Field label={`A problem stays on screen for ${s.redSeconds} seconds`} hint="Then the camera scans again by itself. The volunteer can always tap Next person sooner.">
          <input type="range" min={2} max={15} value={s.redSeconds} onChange={(e) => set('redSeconds', Number(e.target.value))} className="accent-primary" />
        </Field>
        <Field label="Scanner headline" hint="A line at the top of the scanner, for example “Welcome to TAC 50th!”. Leave empty for none.">
          <input className={input} value={s.scanHeadline} maxLength={60} onChange={(e) => set('scanHeadline', e.target.value)} />
        </Field>
      </div>

      <div className={box}>
        <div>
          <h2 className="text-lg font-bold">Raffle</h2>
          <p className="text-sm text-muted">For every raffle. Each event’s background and colors are set on its Raffle page.</p>
        </div>
        <Field label="Headline over the winner" hint="Shown above the number once it lands.">
          <input className={input} value={s.raffleHeadline} maxLength={40} placeholder="Winner" onChange={(e) => set('raffleHeadline', e.target.value)} />
        </Field>
        <div role="radiogroup" aria-label="Spin length" className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Spin length</span>
          <div className="grid grid-cols-3 gap-2">
            {SPINS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={s.spin === p.id}
                onClick={() => set('spin', p.id)}
                className={`flex h-10 cursor-pointer items-center justify-center rounded-xl border text-sm font-semibold transition-colors duration-200 ${s.spin === p.id ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong hover:bg-soft'}`}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>
        <Toggle on={s.showNameDefault} set={(v) => set('showNameDefault', v)} label="Show winner’s name" hint="Whether the Raffle page starts with the name on. It can still be switched for each draw." />
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-note p-3 text-sm text-note-ink">
          {error}
        </p>
      )}
      {/* Sticks to the bottom while there's something to save, so it's in reach from any section. */}
      <div className={`flex flex-wrap items-center gap-2 ${changed ? 'sticky bottom-24 z-10 rounded-2xl border border-line bg-surface p-3 shadow-lg lg:bottom-4' : ''}`}>
        <button
          type="button"
          onClick={save}
          disabled={!changed || !!pending}
          className="flex h-11 cursor-pointer items-center rounded-xl bg-accent px-5 font-bold text-accent-ink transition-colors duration-200 hover:bg-accent-hover disabled:cursor-default disabled:opacity-50"
        >
          {pending === 'save' ? 'Saving…' : 'Save for everyone'}
        </button>
        {changed && !pending && (
          <button type="button" onClick={() => setS(saved)} className="flex h-11 cursor-pointer items-center rounded-xl px-4 font-semibold text-muted hover:bg-soft hover:text-ink">
            Cancel
          </button>
        )}
      </div>
    </>
  )
}
