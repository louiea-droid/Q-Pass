'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { saveThemeAction } from '@/app/actions'
import { toast } from '@/app/toast'
import { PRESETS, inkOn, themeProblems, type Theme } from '@/lib/theme'

const DARK_SURFACE = '#263746' // dark mode's cards (globals.css), where the main color is the text color

/** Swatch: the dark color as a panel with the main color as a button on it. */
function Swatch({ t }: { t: Theme }) {
  return (
    <span aria-hidden="true" className="flex h-14 w-full items-center justify-center rounded-lg" style={{ background: t.primary }}>
      <span className="h-5 w-12 rounded-full" style={{ background: t.accent }} />
    </span>
  )
}

export default function ThemeSettings({ saved }: { saved: Theme }) {
  const router = useRouter()
  const [t, setT] = useState(saved)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const custom = !PRESETS.some((p) => p.preset === t.preset)
  const problems = themeProblems(t)
  const changed = t.preset !== saved.preset || t.accent !== saved.accent || t.primary !== saved.primary

  async function save() {
    setPending(true)
    setError('')
    const r = await saveThemeAction(t)
    setPending(false)
    if (r.error) return setError(r.error)
    toast('Theme saved for everyone')
    router.refresh()
  }

  const card = (on: boolean) =>
    `flex cursor-pointer flex-col gap-2 rounded-xl border-2 p-2 text-left text-sm font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
      on ? 'border-primary bg-soft' : 'border-line hover:bg-soft'
    }`

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div>
        <h2 className="text-lg font-bold">Color theme</h2>
        <p className="text-sm text-muted">The colors of buttons, headings and panels. Light or dark mode is still chosen on each device (the sun / moon button).</p>
      </div>

      <div role="radiogroup" aria-label="Color theme" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PRESETS.map((p) => {
          const on = t.preset === p.preset
          return (
            <button key={p.preset} type="button" role="radio" aria-checked={on} onClick={() => setT(p)} className={card(on)}>
              <Swatch t={p} />
              {p.name}
            </button>
          )
        })}
        <button type="button" role="radio" aria-checked={custom} onClick={() => setT({ ...t, preset: 'custom' })} className={card(custom)}>
          <span aria-hidden="true" className="h-14 w-full rounded-lg bg-[conic-gradient(#f87171,#fbbf24,#a3e635,#34d399,#60a5fa,#c084fc,#f87171)]" />
          Custom
        </button>
      </div>

      {custom && (
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ['accent', 'Main color', 'Buttons and highlights. In dark mode, also headings.'],
              ['primary', 'Dark color', 'Headings, links and panels in light mode.'],
            ] as const
          ).map(([key, label, hint]) => (
            <label key={key} className="flex items-center gap-3 rounded-xl border border-line p-3">
              <input
                type="color"
                value={t[key]}
                onChange={(e) => setT({ ...t, preset: 'custom', [key]: e.target.value })}
                className="size-11 shrink-0 cursor-pointer rounded-lg border border-line-strong bg-transparent"
              />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{label}</span>
                <span className="block text-xs text-muted">{hint}</span>
              </span>
            </label>
          ))}
        </div>
      )}

      {/* What it will look like, in both modes. */}
      <div aria-label="Preview" role="group" className="grid gap-2 sm:grid-cols-2">
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-white p-3 text-[#1b1c1f]">
          <span className="text-xs font-semibold text-[#4e5a65]">Light mode</span>
          <span className="text-lg font-extrabold" style={{ color: t.primary }}>Check-in desk</span>
          <span className="rounded-lg p-2 text-sm font-semibold text-white" style={{ background: t.primary }}>Arrived: 128</span>
          <span className="w-fit rounded-xl px-4 py-2 text-sm font-bold" style={{ background: t.accent, color: inkOn(t.accent) }}>Check in</span>
        </div>
        <div className="flex flex-col gap-2 rounded-xl border border-[#33475a] p-3 text-[#eef2f4]" style={{ background: DARK_SURFACE }}>
          <span className="text-xs font-semibold text-[#a9b8c5]">Dark mode</span>
          <span className="text-lg font-extrabold" style={{ color: t.accent }}>Check-in desk</span>
          <span className="rounded-lg bg-[#1f2e3b] p-2 text-sm font-semibold">Arrived: 128</span>
          <span className="w-fit rounded-xl px-4 py-2 text-sm font-bold" style={{ background: t.accent, color: inkOn(t.accent) }}>Check in</span>
        </div>
      </div>

      {problems.length > 0 && (
        <ul role="status" className="flex list-disc flex-col gap-1 rounded-xl bg-note py-3 pr-3 pl-7 text-sm text-note-ink">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-note p-3 text-sm text-note-ink">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={save}
          disabled={!changed || pending}
          className="flex h-11 cursor-pointer items-center rounded-xl bg-accent px-5 font-bold text-accent-ink transition-colors duration-200 hover:bg-accent-hover disabled:cursor-default disabled:opacity-50"
        >
          {pending ? 'Saving…' : 'Save for everyone'}
        </button>
        {changed && !pending && (
          <button type="button" onClick={() => setT(saved)} className="flex h-11 cursor-pointer items-center rounded-xl px-4 font-semibold text-muted hover:bg-soft hover:text-ink">
            Cancel
          </button>
        )}
      </div>
    </div>
  )
}
