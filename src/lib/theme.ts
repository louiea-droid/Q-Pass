/** The app's color theme, chosen by the super admin for everyone (Settings). Light/dark stays per device. */
export type Theme = { preset: string; accent: string; primary: string }

// accent: button fills and highlights, and the text color in dark mode. primary: headings, links and panels in light mode.
export const PRESETS: (Theme & { name: string })[] = [
  { preset: 'lime', name: 'Lime', accent: '#a8f06a', primary: '#263746' },
  { preset: 'sky', name: 'Sky', accent: '#7dd3fc', primary: '#1e3a5f' },
  { preset: 'mint', name: 'Mint', accent: '#6ee7b7', primary: '#173b36' },
  { preset: 'gold', name: 'Gold', accent: '#fcd34d', primary: '#3a2f14' },
  { preset: 'sunset', name: 'Sunset', accent: '#fdba74', primary: '#4a2a1f' },
  { preset: 'berry', name: 'Berry', accent: '#f0abfc', primary: '#3d1f4a' },
]
export const DEFAULT_THEME: Theme = PRESETS[0]

const HEX = /^#[0-9a-f]{6}$/i
const INK = '#1b1c1f'
const DARK_SURFACE = '#263746'

/** Only well-formed themes: the colors go straight into the page's CSS. */
export function cleanTheme(x: unknown): Theme | null {
  const t = x as Theme | null
  if (!t || typeof t.preset !== 'string' || !HEX.test(t.accent) || !HEX.test(t.primary)) return null
  return { preset: t.preset.slice(0, 20), accent: t.accent.toLowerCase(), primary: t.primary.toLowerCase() }
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/** Text on a button of this color: dark, or white when white reads better. */
export const inkOn = (accent: string) => (contrast(accent, INK) >= contrast(accent, '#ffffff') ? INK : '#ffffff')

/** What would be hard to read with this theme (empty: all fine). */
export function themeProblems(t: Theme): string[] {
  const out: string[] = []
  if (contrast(t.accent, inkOn(t.accent)) < 4.5) out.push('Button text is hard to read on the main color. Try a lighter or darker main color.')
  if (contrast(t.accent, DARK_SURFACE) < 4.5) out.push('The main color is too dark to read in dark mode. Try a lighter one.')
  if (contrast(t.primary, '#ffffff') < 4.5) out.push('The dark color is too light for headings on white. Try a darker one.')
  return out
}

/** CSS that puts the theme on every page; empty for the built-in look. html:root outranks globals.css in both modes. */
export function themeCss(t: Theme | null): string {
  if (!t || (t.accent === DEFAULT_THEME.accent && t.primary === DEFAULT_THEME.primary)) return ''
  const { accent: a, primary: p } = t
  return (
    `html:root{--accent:${a};--accent-hover:color-mix(in srgb,${a} 70%,white);--accent-ink:${inkOn(a)};--primary:${p};--ring:${p};--hero:${p}}` +
    `html:root[data-theme="dark"]{--primary:${a};--ring:${a};--hero:#1f2e3b}`
  )
}
