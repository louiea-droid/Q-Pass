import { expect, test } from 'vitest'
import { PRESETS, cleanTheme, contrast, inkOn, themeCss, themeProblems } from './theme'

test('every ready-made theme is readable', () => {
  for (const t of PRESETS) expect(themeProblems(t), t.name).toEqual([])
})

test('contrast: black on white is 21', () => expect(contrast('#000000', '#ffffff')).toBeCloseTo(21))

test('button text turns white on a dark main color', () => {
  expect(inkOn('#a8f06a')).toBe('#1b1c1f')
  expect(inkOn('#1e3a8a')).toBe('#ffffff')
})

test('a pale dark color and a dark main color are flagged', () => {
  expect(themeProblems({ preset: 'custom', accent: '#1e3a8a', primary: '#dddddd' })).toHaveLength(2)
})

test('cleanTheme rejects anything that is not a plain hex color (it goes into CSS)', () => {
  expect(cleanTheme({ preset: 'x', accent: 'red;}body{display:none', primary: '#000000' })).toBeNull()
  expect(cleanTheme(null)).toBeNull()
  expect(cleanTheme({ preset: 'custom', accent: '#ABCDEF', primary: '#000000' })).toEqual({ preset: 'custom', accent: '#abcdef', primary: '#000000' })
})

test('themeCss: nothing for the built-in look, variables otherwise', () => {
  expect(themeCss(null)).toBe('')
  expect(themeCss(PRESETS[0])).toBe('')
  const css = themeCss(PRESETS[1])
  expect(css).toContain('--accent:#7dd3fc')
  expect(css).toContain('html:root[data-theme="dark"]{--primary:#7dd3fc')
})
