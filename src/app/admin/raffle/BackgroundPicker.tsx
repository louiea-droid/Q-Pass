'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { setRaffleBackgroundAction, setRaffleColorsAction, uploadRaffleBackgroundAction } from '@/app/actions'
import { toast } from '@/app/toast'
import { Backdrop, LabelSpots } from '@/app/raffle/RaffleScreen'
import { DEFAULT_FRAMING, PATTERNS, SPOTS, bgStyle, colorVars, labelOf, type Framing, type Pattern, type RaffleBg, type RaffleColors, type Spot } from '@/lib/raffleBg'
import { shrink } from '@/lib/shrink'
import { contrast } from '@/lib/theme'

type Kind = 'none' | 'color' | 'pattern' | 'image'
const KINDS: [Kind, string][] = [
  ['none', 'Default'],
  ['color', 'Color'],
  ['pattern', 'Pattern'],
  ['image', 'Your image'],
]
// The three colors the room sees, in the order they appear on the screen.
const COLOR_PARTS: ['text' | 'tile' | 'digit', string, string][] = [
  ['text', 'Text', '“Winner”, the name and the labels'],
  ['tile', 'Number boxes', 'The boxes the numbers land in'],
  ['digit', 'Numbers', 'The ticket number in the boxes'],
]
// The two labels at the stage's edge, as the Labels section lists them.
const LABEL_PARTS: ['name' | 'draw', string][] = [
  ['name', 'Event name'],
  ['draw', 'Draw number'],
]
const SWATCHES = ['#263746', '#1e3a5f', '#14532d', '#4a1d2f', '#3b0764', '#7c2d12', '#111111']

/** Raffle → Background & colors: the event's display background and text / number colors, with a live preview.
 *  onSaved: reload the raffle state. */
export default function BackgroundPicker({ event, current, currentColors, onSaved, className }: {
  event: string
  current?: RaffleBg | null
  currentColors?: RaffleColors | null
  onSaved(): Promise<void>
  className: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const title = useId()
  const [kind, setKind] = useState<Kind>('none')
  const [color, setColor] = useState(SWATCHES[0])
  const [pattern, setPattern] = useState<Pattern>('confetti')
  const [upload, setUpload] = useState<{ blob: Blob; url: string } | null>(null)
  const [framing, setFraming] = useState<Framing>(DEFAULT_FRAMING)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const [colors, setColors] = useState<RaffleColors>({})
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => () => void (upload && URL.revokeObjectURL(upload.url)), [upload])

  function open() {
    // Start from what the screen shows now.
    setKind(current?.kind ?? 'none')
    if (current && current.kind !== 'image') setColor(current.color)
    if (current?.kind === 'pattern') setPattern(current.pattern)
    setUpload(null)
    setFraming((current?.kind === 'image' && current.framing) || DEFAULT_FRAMING)
    setColors(currentColors ?? {})
    setError('')
    ref.current?.showModal()
  }

  const savedImage = current?.kind === 'image' ? current : null
  const draft: RaffleBg | null =
    kind === 'color' ? { kind, color }
    : kind === 'pattern' ? { kind, pattern, color }
    : kind === 'image' ? (upload ? { kind, url: upload.url, path: '', framing } : savedImage && { ...savedImage, framing })
    : null

  async function pick(file: File | undefined) {
    if (!file) return
    setError('')
    try {
      const blob = await shrink(file, 1920, 'image/jpeg')
      setUpload({ blob, url: URL.createObjectURL(blob) })
      setFraming(DEFAULT_FRAMING)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function save() {
    setPending(true)
    setError('')
    let r: { error?: string } = {}
    if (!bgChanged) {
      // Only the colors changed.
    } else if (kind === 'image' && upload) {
      const form = new FormData()
      form.append('image', upload.blob, 'background.jpg')
      form.append('framing', JSON.stringify(framing))
      r = await uploadRaffleBackgroundAction(event, form)
    } else {
      r = await setRaffleBackgroundAction(event, draft) // for the saved image: only its framing
    }
    if (!r.error && colorsChanged) r = await setRaffleColorsAction(event, colors)
    if (!r.error) await onSaved()
    setPending(false)
    if (r.error) return setError(r.error)
    ref.current?.close()
    toast('Saved. The display screen changes in a moment.')
  }

  const pill = (on: boolean) =>
    `flex h-10 cursor-pointer items-center justify-center rounded-xl border px-3 text-sm font-semibold transition-colors duration-200 ${
      on ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong hover:bg-soft'
    }`
  const framed = JSON.stringify(framing) !== JSON.stringify(savedImage?.framing ?? DEFAULT_FRAMING)
  const bgChanged = kind === 'image' ? !!upload || (!!savedImage && framed) : JSON.stringify(draft) !== JSON.stringify(current ?? null)
  const colorsChanged = JSON.stringify(colors) !== JSON.stringify(currentColors ?? {})
  const canSave = !pending && (bgChanged || colorsChanged) && !(kind === 'image' && !draft)
  const hardToRead = colors.tile && colors.digit && contrast(colors.tile, colors.digit) < 3
  // Dragging (or arrow keys) moves the focus point; the picture follows the pointer, slower when zoomed in.
  const canMove = kind === 'image' && !!draft && framing.fit === 'cover'
  const nudge = (dx: number, dy: number) =>
    setFraming((f) => ({ ...f, x: Math.min(100, Math.max(0, f.x - dx / f.zoom)), y: Math.min(100, Math.max(0, f.y - dy / f.zoom)) }))
  const move = canMove
    ? {
        tabIndex: 0,
        role: 'application',
        'aria-label': 'Image position. Drag, or use the arrow keys, to move the picture.',
        onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, y: e.clientY }
        },
        onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
          if (!drag.current) return
          const box = e.currentTarget.getBoundingClientRect()
          nudge(((e.clientX - drag.current.x) / box.width) * 100, ((e.clientY - drag.current.y) / box.height) * 100)
          drag.current = { x: e.clientX, y: e.clientY }
        },
        onPointerUp: () => (drag.current = null),
        onKeyDown: (e: React.KeyboardEvent) => {
          const d = ({ ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] } as Record<string, [number, number]>)[e.key]
          if (!d) return
          e.preventDefault()
          nudge(...d)
        },
      }
    : {}

  return (
    <>
      <button type="button" onClick={open} className={className}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <circle cx="9" cy="9" r="2" />
          <path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21" />
        </svg>
        Background & colors
      </button>
      <dialog
        ref={ref}
        aria-labelledby={title}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/50"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <h2 id={title} className="text-lg font-bold">
            Display background, colors and labels
          </h2>
          <form method="dialog">
            <button aria-label="Close" className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-2xl leading-none hover:bg-soft">
              ✕
            </button>
          </form>
        </div>

        <div className="flex flex-col gap-4 p-5">
          {/* The projector, small: same backdrop and dimming as the real screen. */}
          <div
            {...move}
            style={colorVars(colors)}
            className={`@container relative isolate flex aspect-video touch-none items-center justify-center overflow-hidden rounded-xl border border-line bg-hero text-hero-ink select-none [--u:1cqw] ${canMove ? 'cursor-grab focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:cursor-grabbing' : ''}`}
          >
            <Backdrop bg={draft} />
            <LabelSpots
              labels={LABEL_PARTS.flatMap(([k]) => {
                const l = labelOf(colors, k)
                if (!l.show) return []
                const el = k === 'name'
                  ? <p key={k} className="font-semibold text-hero-muted" style={{ fontSize: 'calc(var(--u)*1.8)' }}>{event}</p>
                  : <p key={k} className="font-bold text-gold" style={{ fontSize: 'calc(var(--u)*1.8)' }}>Draw 1</p>
                return [{ at: l.at, el }]
              })}
            />
            <div className="pointer-events-none text-center">
              <p className="font-bold text-hero-muted" style={{ fontSize: 'calc(var(--u)*3)' }}>Winner</p>
              <div className="flex justify-center" style={{ gap: 'calc(var(--u)*1.2)', marginTop: 'calc(var(--u)*2)' }}>
                {[...'0057'].map((d, i) => (
                  <span key={i} className="grid place-items-center bg-accent font-extrabold text-accent-ink" style={{ width: 'calc(var(--u)*9)', height: 'calc(var(--u)*12)', borderRadius: 'calc(var(--u)*1.2)', fontSize: 'calc(var(--u)*8)' }}>
                    {d}
                  </span>
                ))}
              </div>
              <p className="font-bold text-hero-ink" style={{ fontSize: 'calc(var(--u)*3.4)', marginTop: 'calc(var(--u)*2)' }}>Juan Dela Cruz</p>
            </div>
          </div>

          <div role="radiogroup" aria-label="Background type" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {KINDS.map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={pill(kind === k)}>
                {label}
              </button>
            ))}
          </div>

          {kind === 'none' && <p className="text-sm text-muted">The usual dark screen in the app’s colors.</p>}

          {kind === 'pattern' && (
            <div role="radiogroup" aria-label="Pattern" className="grid grid-cols-4 gap-2">
              {PATTERNS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={pattern === p.id}
                  onClick={() => setPattern(p.id)}
                  className={`flex cursor-pointer flex-col gap-1.5 rounded-xl border-2 p-1.5 text-xs font-semibold [--u:0.5rem] ${pattern === p.id ? 'border-primary' : 'border-line hover:bg-soft'}`}
                >
                  <span aria-hidden="true" className="h-12 rounded-lg" style={bgStyle({ kind: 'pattern', pattern: p.id, color })} />
                  {p.name}
                </button>
              ))}
            </div>
          )}

          {(kind === 'color' || kind === 'pattern') && (
            <div className="flex flex-wrap items-center gap-2">
              {SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Color ${c}`}
                  aria-pressed={color === c}
                  onClick={() => setColor(c)}
                  className={`size-9 cursor-pointer rounded-full border-2 ${color === c ? 'border-primary ring-2 ring-primary ring-offset-2 ring-offset-surface' : 'border-line-strong'}`}
                  style={{ background: c }}
                />
              ))}
              <label className="flex h-9 cursor-pointer items-center gap-2 rounded-full border border-line-strong pr-3 pl-1 text-sm font-semibold hover:bg-soft">
                <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="size-7 cursor-pointer rounded-full bg-transparent" />
                Any color
              </label>
            </div>
          )}

          {kind === 'image' && (
            <div className="flex flex-col gap-2">
              <label className="flex h-11 w-fit cursor-pointer items-center rounded-xl border border-line-strong px-4 text-sm font-semibold hover:bg-soft focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring">
                {upload || savedImage ? 'Choose a different image' : 'Choose an image'}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
              </label>
              <p className="text-xs text-muted">A wide picture (like 1920 × 1080) fills the screen best. It’s darkened a little so the numbers stand out.</p>
            </div>
          )}

          {kind === 'image' && draft && (
            <div className="flex flex-col gap-3 rounded-xl border border-line p-3">
              <div role="radiogroup" aria-label="How the image fits" className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['cover', 'Fill the screen'],
                    ['contain', 'Show whole image'],
                  ] as const
                ).map(([fit, label]) => (
                  <button key={fit} type="button" role="radio" aria-checked={framing.fit === fit} onClick={() => setFraming({ ...framing, fit })} className={pill(framing.fit === fit)}>
                    {label}
                  </button>
                ))}
              </div>
              {framing.fit === 'cover' ? (
                <>
                  <label className="flex items-center gap-3 text-sm font-semibold">
                    Zoom
                    <input
                      type="range"
                      min={1}
                      max={3}
                      step={0.05}
                      value={framing.zoom}
                      onChange={(e) => setFraming({ ...framing, zoom: Number(e.target.value) })}
                      className="min-w-0 flex-1 accent-primary"
                    />
                    <span className="w-12 text-right tabular-nums text-muted">{Math.round(framing.zoom * 100)}%</span>
                  </label>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted">Drag the preview to choose which part shows.</p>
                    <button type="button" onClick={() => setFraming({ ...framing, zoom: 1, x: 50, y: 50 })} className="h-9 cursor-pointer rounded-lg px-3 text-sm font-semibold text-muted hover:bg-soft hover:text-ink">
                      Reset
                    </button>
                  </div>
                </>
              ) : (
                <label className="flex items-center gap-3 text-sm font-semibold">
                  <input type="color" value={framing.fill} onChange={(e) => setFraming({ ...framing, fill: e.target.value })} className="size-9 cursor-pointer rounded-lg bg-transparent" />
                  Color around the image
                </label>
              )}
            </div>
          )}

          <fieldset className="flex flex-col gap-2 border-t border-line pt-4">
            <legend className="mb-2 text-sm font-bold">Colors</legend>
            {COLOR_PARTS.map(([key, label, hint]) => (
              <div key={key} className="flex items-center gap-3">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input
                    type="color"
                    value={colors[key] ?? (key === 'text' ? '#ffffff' : key === 'tile' ? '#a8f06a' : '#1b1c1f')}
                    onChange={(e) => setColors({ ...colors, [key]: e.target.value })}
                    className="size-10 shrink-0 cursor-pointer rounded-lg border border-line-strong bg-transparent"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{label}</span>
                    <span className="block text-xs text-muted">{colors[key] ? hint : `${hint}. Now: the app’s colors`}</span>
                  </span>
                </label>
                {colors[key] && (
                  <button
                    type="button"
                    onClick={() => setColors(Object.fromEntries(Object.entries(colors).filter(([k]) => k !== key)))}
                    className="h-9 shrink-0 cursor-pointer rounded-lg px-3 text-sm font-semibold text-muted hover:bg-soft hover:text-ink"
                  >
                    Use app color
                  </button>
                )}
              </div>
            ))}
            {hardToRead && <p role="status" className="rounded-xl bg-note p-3 text-sm text-note-ink">The numbers are hard to read on those boxes. Pick colors further apart.</p>}
          </fieldset>

          <fieldset className="flex flex-col gap-3 border-t border-line pt-4">
            <legend className="mb-2 text-sm font-bold">Labels</legend>
            {LABEL_PARTS.map(([key, label]) => {
              const l = labelOf(colors, key)
              return (
                <div key={key} className="flex flex-wrap items-center gap-3">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm font-semibold">
                    <input type="checkbox" checked={l.show} onChange={(e) => setColors({ ...colors, [key]: { ...l, show: e.target.checked } })} className="size-5 shrink-0 cursor-pointer accent-primary" />
                    Show {label.toLowerCase()}
                  </label>
                  <select
                    aria-label={`${label} position`}
                    value={l.at}
                    disabled={!l.show}
                    onChange={(e) => setColors({ ...colors, [key]: { ...l, at: e.target.value as Spot } })}
                    className="h-10 cursor-pointer rounded-xl border border-line-strong bg-surface px-3 text-sm font-semibold disabled:cursor-default disabled:opacity-50"
                  >
                    {SPOTS.map(([s, name]) => (
                      <option key={s} value={s}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              )
            })}
          </fieldset>

          {error && (
            <p role="alert" className="rounded-xl bg-note p-3 text-sm text-note-ink">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => ref.current?.close()} className="flex h-11 cursor-pointer items-center rounded-xl px-4 font-semibold text-muted hover:bg-soft hover:text-ink">
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!canSave}
              className="flex h-11 cursor-pointer items-center rounded-xl bg-accent px-5 font-bold text-accent-ink transition-colors duration-200 hover:bg-accent-hover disabled:cursor-default disabled:opacity-50"
            >
              {pending ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      </dialog>
    </>
  )
}
