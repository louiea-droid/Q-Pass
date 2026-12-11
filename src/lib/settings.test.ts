import { expect, test } from 'vitest'
import { DEFAULT_SETTINGS, appName, cleanSettings, spinScale } from './settings'

test('nothing saved: the defaults', () => {
  expect(cleanSettings(null)).toEqual(DEFAULT_SETTINGS)
  expect(cleanSettings('junk')).toEqual(DEFAULT_SETTINGS)
})

test('each field is checked on its own; a bad one keeps its default', () => {
  const s = cleanSettings({ name: '  TAC   Church ', font: 'comic', redSeconds: 99, spin: 'long', sound: 'yes', raffleHeadline: '   ' })
  expect(s.name).toBe('TAC Church')
  expect(s.font).toBe('jakarta')
  expect(s.redSeconds).toBe(15)
  expect(s.spin).toBe('long')
  expect(s.sound).toBe(true)
  expect(s.raffleHeadline).toBe('Winner')
})

test('a logo needs an https address', () => {
  expect(cleanSettings({ logo: { url: 'javascript:alert(1)', path: 'x' } }).logo).toBeNull()
  expect(cleanSettings({ logo: { url: 'https://x.supabase.co/l.png', path: 'l.png' } }).logo).toEqual({ url: 'https://x.supabase.co/l.png', path: 'l.png' })
})

test('the app keeps its name until one is set; spin lengths scale the reels', () => {
  expect(appName(DEFAULT_SETTINGS)).toBe('Q-Pass')
  expect(appName({ ...DEFAULT_SETTINGS, name: 'TAC' })).toBe('TAC')
  expect(spinScale('normal')).toBe(1)
  expect(spinScale('short')).toBeLessThan(1)
})
