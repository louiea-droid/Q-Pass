import type { CSSProperties } from 'react'

/** An event's raffle display background (events.raffle_bg); null = the built-in look. */
export type RaffleBg =
  | { kind: 'color'; color: string }
  | { kind: 'pattern'; pattern: Pattern; color: string }
  | { kind: 'image'; url: string; path: string; framing?: Framing }

/** How an image sits on the screen. cover: fills it, zoomed (1-3) toward the focus point x/y (0-100 %), which dragging
 *  moves. contain: the whole image, with `fill` in the space left over. */
export type Framing = { fit: 'cover' | 'contain'; zoom: number; x: number; y: number; fill: string }
export const DEFAULT_FRAMING: Framing = { fit: 'cover', zoom: 1, x: 50, y: 50, fill: '#000000' }

export const PATTERNS = [
  { id: 'confetti', name: 'Confetti' },
  { id: 'dots', name: 'Dots' },
  { id: 'stripes', name: 'Stripes' },
  { id: 'glow', name: 'Glow' },
] as const
export type Pattern = (typeof PATTERNS)[number]['id']

const HEX = /^#[0-9a-f]{6}$/i

/** A color or pattern from the picker, checked: it goes into the page's CSS. Images are only made by the upload. */
export function cleanPick(x: unknown): RaffleBg | null {
  const b = x as RaffleBg | null
  if (!b) return null
  if (b.kind === 'color' && HEX.test(b.color)) return { kind: 'color', color: b.color }
  if (b.kind === 'pattern' && HEX.test(b.color) && PATTERNS.some((p) => p.id === b.pattern)) return { kind: 'pattern', pattern: b.pattern, color: b.color }
  throw new Error('That background isn’t one the app knows.')
}

const clamp = (n: unknown, lo: number, hi: number, d: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d)

/** Framing from the picker, checked: it goes into the page's styles. */
export function cleanFraming(x: unknown): Framing {
  const f = (x ?? {}) as Partial<Framing>
  return {
    fit: f.fit === 'contain' ? 'contain' : 'cover',
    zoom: clamp(f.zoom, 1, 3, 1),
    x: clamp(f.x, 0, 100, 50),
    y: clamp(f.y, 0, 100, 50),
    fill: typeof f.fill === 'string' && HEX.test(f.fill) ? f.fill : '#000000',
  }
}

/** The image's own styles for Backdrop's <img>. */
export function imageStyle(f: Framing = DEFAULT_FRAMING): CSSProperties {
  const at = `${f.x}% ${f.y}%`
  return f.fit === 'contain'
    ? { objectFit: 'contain' }
    : { objectFit: 'cover', objectPosition: at, transformOrigin: at, transform: f.zoom > 1 ? `scale(${f.zoom})` : undefined }
}

const mix = (c: string, other: string, pct: number) => `color-mix(in srgb, ${c}, ${other} ${pct}%)`

/** The CSS background for a choice (undefined: the built-in look). An image's is only the fill around it; Backdrop draws
 *  the image itself. Sized in --u so the small preview matches the projector. */
export function bgStyle(bg: RaffleBg | null | undefined): CSSProperties | undefined {
  if (!bg) return undefined
  if (bg.kind === 'image') return { background: bg.framing?.fit === 'contain' ? bg.framing.fill : '#000000' }
  const c = bg.color
  if (bg.kind === 'color') return { background: c }
  const t = 'calc(var(--u) * 6)' // one pattern tile
  switch (bg.pattern) {
    case 'dots':
      return { background: `radial-gradient(${mix(c, 'white', 22)} 14%, transparent 15%) 0 0 / ${t} ${t}, ${c}` }
    case 'stripes':
      return { background: `repeating-linear-gradient(135deg, ${c} 0 calc(var(--u) * 2.5), ${mix(c, 'black', 18)} 0 calc(var(--u) * 5))` }
    case 'glow':
      return { background: `radial-gradient(circle at 30% 20%, ${mix(c, 'white', 35)}, transparent 60%), linear-gradient(160deg, ${c}, ${mix(c, 'black', 50)})` }
    case 'confetti': {
      const s = `calc(var(--u) * 14)`
      const dot = (x: number, y: number, color: string, r: number) => `radial-gradient(circle at ${x}% ${y}%, ${color} calc(var(--u) * ${r}), transparent calc(var(--u) * ${r + 0.1}))`
      return {
        background: [dot(15, 20, '#e2b33c', 0.5), dot(65, 35, '#ffffffcc', 0.4), dot(40, 75, mix(c, 'white', 45), 0.55), dot(85, 80, '#f472b6', 0.4), dot(90, 10, '#7dd3fc', 0.35)]
          .map((g) => `${g} 0 0 / ${s} ${s}`)
          .concat(c)
          .join(', '),
      }
    }
  }
}

/** Where a label sits on the display screen. */
export const SPOTS = [
  ['tl', 'Top left'],
  ['tc', 'Top center'],
  ['tr', 'Top right'],
  ['bl', 'Bottom left'],
  ['bc', 'Bottom center'],
  ['br', 'Bottom right'],
] as const
export type Spot = (typeof SPOTS)[number][0]
export type Label = { show: boolean; at: Spot }
const LABEL_DEFAULTS = { name: { show: true, at: 'tl' }, draw: { show: true, at: 'tr' } } as const satisfies Record<string, Label>

/** An event's raffle display look (events.raffle_colors): colors (one left out follows the app theme),
 *  and the event name and draw number labels (one left out stays on, where it always was). */
export type RaffleColors = { text?: string; tile?: string; digit?: string; name?: Label; draw?: Label }

export const labelOf = (c: RaffleColors | null | undefined, k: keyof typeof LABEL_DEFAULTS): Label => c?.[k] ?? LABEL_DEFAULTS[k]

/** Colors and labels from the picker, checked: they go into the page's styles. Null when all are left as they come. */
export function cleanColors(x: unknown): RaffleColors | null {
  const c = (x ?? {}) as RaffleColors
  const out: RaffleColors = {}
  for (const k of ['text', 'tile', 'digit'] as const) if (typeof c[k] === 'string' && HEX.test(c[k])) out[k] = c[k].toLowerCase()
  for (const k of ['name', 'draw'] as const) {
    const l = c[k]
    if (l && typeof l.show === 'boolean' && SPOTS.some(([s]) => s === l.at)) out[k] = { show: l.show, at: l.at }
  }
  return Object.keys(out).length ? out : null
}

/** The colors as the stage's CSS variables: text = labels and name, tile = the number boxes, digit = the numbers on them. */
export function colorVars(c: RaffleColors | null | undefined): CSSProperties | undefined {
  if (!c) return undefined
  return {
    ...(c.text && { '--hero-ink': c.text, '--hero-muted': `color-mix(in srgb, ${c.text} 78%, transparent)` }),
    ...(c.tile && { '--accent': c.tile }),
    ...(c.digit && { '--accent-ink': c.digit }),
  } as CSSProperties
}
