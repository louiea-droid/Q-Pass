import { expect, test } from 'vitest'
import { DEFAULT_FRAMING, PATTERNS, bgStyle, cleanColors, cleanFraming, cleanPick, colorVars, imageStyle, labelOf } from './raffleBg'

test('cleanPick keeps colors and known patterns', () => {
  expect(cleanPick(null)).toBeNull()
  expect(cleanPick({ kind: 'color', color: '#112233', extra: 1 })).toEqual({ kind: 'color', color: '#112233' })
  expect(cleanPick({ kind: 'pattern', pattern: 'dots', color: '#112233' })).toEqual({ kind: 'pattern', pattern: 'dots', color: '#112233' })
})

test('cleanPick refuses CSS tricks and images (only the upload makes those)', () => {
  expect(() => cleanPick({ kind: 'color', color: 'red;background:url(x)' })).toThrow()
  expect(() => cleanPick({ kind: 'pattern', pattern: 'nope', color: '#112233' })).toThrow()
  expect(() => cleanPick({ kind: 'image', url: 'https://evil.example/x.jpg', path: 'x' })).toThrow()
})

test('every pattern draws something', () => {
  for (const p of PATTERNS) expect(bgStyle({ kind: 'pattern', pattern: p.id, color: '#334455' })?.background).toContain('#334455')
  expect(bgStyle(null)).toBeUndefined()
})

test('cleanFraming keeps zoom and focus in range and drops bad colors', () => {
  expect(cleanFraming(undefined)).toEqual(DEFAULT_FRAMING)
  expect(cleanFraming({ fit: 'contain', zoom: 9, x: -5, y: 'a', fill: 'red;}' })).toEqual({ fit: 'contain', zoom: 3, x: 0, y: 50, fill: '#000000' })
})

test('imageStyle zooms toward the focus point; a whole image only fits', () => {
  expect(imageStyle({ ...DEFAULT_FRAMING, zoom: 2, x: 80, y: 20 })).toMatchObject({ objectPosition: '80% 20%', transformOrigin: '80% 20%', transform: 'scale(2)' })
  expect(imageStyle({ ...DEFAULT_FRAMING, fit: 'contain', zoom: 2 })).toEqual({ objectFit: 'contain' })
})

test('around a whole image: its fill color', () => {
  const img = { kind: 'image' as const, url: 'u', path: 'p' }
  expect(bgStyle({ ...img, framing: { ...DEFAULT_FRAMING, fit: 'contain', fill: '#123456' } })?.background).toBe('#123456')
  expect(bgStyle(img)?.background).toBe('#000000')
})

test('cleanColors keeps only real colors; none set means follow the theme', () => {
  expect(cleanColors({ text: '#FFFFFF', tile: 'red', digit: '#000000' })).toEqual({ text: '#ffffff', digit: '#000000' })
  expect(cleanColors({})).toBeNull()
  expect(cleanColors(null)).toBeNull()
})

test('cleanColors keeps the labels\' on/off and spot; labelOf falls back to today\'s places', () => {
  const c = cleanColors({ name: { show: false, at: 'bc' }, draw: { show: 'no', at: 'middle' } })
  expect(c).toEqual({ name: { show: false, at: 'bc' } })
  expect(labelOf(c, 'name')).toEqual({ show: false, at: 'bc' })
  expect(labelOf(c, 'draw')).toEqual({ show: true, at: 'tr' })
  expect(labelOf(null, 'name')).toEqual({ show: true, at: 'tl' })
})

test('colorVars sets only the chosen variables', () => {
  expect(colorVars({ tile: '#112233' })).toEqual({ '--accent': '#112233' })
  expect(colorVars(null)).toBeUndefined()
})
