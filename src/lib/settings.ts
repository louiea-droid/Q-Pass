/** App-wide settings the super admin picks in Settings (the theme is separate: lib/theme.ts). Saved as settings.app. */
export type AppSettings = {
  name: string // the church's name in place of "Q-Pass"; '' keeps Q-Pass
  logo: { url: string; path: string } | null // replaces the Q-Pass mark; set only by the logo upload
  font: FontId
  largeText: boolean
  sound: boolean // beep on each scan
  vibrate: boolean // buzz on each scan
  redSeconds: number // how long a red result stays before scanning goes on by itself
  scanHeadline: string // a welcome line at the top of the scanner; '' for none
  eventDayOnly: boolean // tickets check in only on their event's date (lib/checkin.ts notEventDay)
  raffleHeadline: string // over the winning number
  spin: Spin
  showNameDefault: boolean // "Show winner's name" when the Raffle page opens
}

export const FONTS = [
  { id: 'jakarta', name: 'Plus Jakarta Sans' },
  { id: 'inter', name: 'Inter' },
  { id: 'nunito', name: 'Nunito' },
  { id: 'poppins', name: 'Poppins' },
  { id: 'lora', name: 'Lora' },
] as const
export type FontId = (typeof FONTS)[number]['id']

export const SPINS = [
  { id: 'short', name: 'Short', scale: 0.7 },
  { id: 'normal', name: 'Normal', scale: 1 },
  // ponytail: capped near 6 s in all, because raffle_draw refuses a new draw for 6 s; a longer spin needs that raised too.
  { id: 'long', name: 'Long', scale: 1.2 },
] as const
export type Spin = (typeof SPINS)[number]['id']
export const spinScale = (s: Spin) => SPINS.find((x) => x.id === s)?.scale ?? 1

export const DEFAULT_SETTINGS: AppSettings = {
  name: '',
  logo: null,
  font: 'jakarta',
  largeText: false,
  sound: true,
  vibrate: true,
  redSeconds: 5,
  scanHeadline: '',
  eventDayOnly: false,
  raffleHeadline: 'Winner',
  spin: 'normal',
  showNameDefault: true,
}

const text = (v: unknown, max: number, d: string) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : d)
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)

/** Settings from the database or the form, checked field by field; anything missing or wrong keeps its default. */
export function cleanSettings(x: unknown): AppSettings {
  const s = (x && typeof x === 'object' ? x : {}) as Partial<Record<keyof AppSettings, unknown>>
  const d = DEFAULT_SETTINGS
  const logo = s.logo as AppSettings['logo']
  return {
    name: text(s.name, 40, d.name),
    logo: logo && typeof logo.url === 'string' && /^https:\/\//.test(logo.url) && typeof logo.path === 'string' ? { url: logo.url, path: logo.path } : null,
    font: FONTS.some((f) => f.id === s.font) ? (s.font as FontId) : d.font,
    largeText: bool(s.largeText, d.largeText),
    sound: bool(s.sound, d.sound),
    vibrate: bool(s.vibrate, d.vibrate),
    redSeconds: typeof s.redSeconds === 'number' && Number.isFinite(s.redSeconds) ? Math.min(15, Math.max(2, Math.round(s.redSeconds))) : d.redSeconds,
    scanHeadline: text(s.scanHeadline, 60, d.scanHeadline),
    eventDayOnly: bool(s.eventDayOnly, d.eventDayOnly),
    raffleHeadline: text(s.raffleHeadline, 40, '') || d.raffleHeadline,
    spin: SPINS.some((p) => p.id === s.spin) ? (s.spin as Spin) : d.spin,
    showNameDefault: bool(s.showNameDefault, d.showNameDefault),
  }
}

export const appName = (s: AppSettings) => s.name || 'Q-Pass'
