import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { layoutOf, themeForRoute, themeOf, THEMES } from './theme'

const css = readFileSync('src/theme.css', 'utf8')
const block = (start: string) => {
  const from = css.indexOf(start)
  return Object.fromEntries([...css.slice(from, css.indexOf('}', from)).matchAll(/--color-([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2].toLowerCase()]))
}
const colors = (id: string) => block(`[data-theme="${id}"]`)

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

describe('themes', () => {
  it.each(THEMES.map((t) => t.id))('%s sets every color and keeps text and marks readable', (id) => {
    const c = colors(id)
    expect(Object.keys(c).sort()).toEqual(Object.keys(colors('iron')).sort())
    expect(c.ink).toBe(themeOf(id).page)
    for (const behind of [c.ink, c.raised, c.hero, c.control]) {
      expect(contrast(c.soft, behind)).toBeGreaterThan(7)
      expect(contrast(c.dim, behind)).toBeGreaterThan(4.5)
      expect(contrast(c.mark, behind)).toBeGreaterThan(4.5)
    }
    expect(contrast(c['on-accent'], c.accent)).toBeGreaterThan(4.5)
    expect(contrast(c.done, c.raised)).toBeGreaterThan(3) // the dot of a trained day
    // Fresh to fried on the muscle map: every step but "fresh" has to stand out from the card.
    for (const heat of ['#facc15', '#fb923c', '#ef4444', '#dc2626']) expect(contrast(heat, c.raised)).toBeGreaterThan(3)
  })
  it('has the same Iron red as the default and as a pick', () => { expect(colors('iron')).toEqual(block('@theme')) })
  it('falls back to the default for a choice it does not know', () => {
    expect(themeOf('neon').id).toBe('iron')
    expect(layoutOf(undefined).id).toBe('overview')
  })
  it('keeps My Gym in its own look', () => {
    expect(themeForRoute('/gym', 'chalk').id).toBe('iron')
    expect(themeForRoute('/gym/dumbbell-rack', 'fieldhouse').id).toBe('iron')
    expect(themeForRoute('/', 'chalk').id).toBe('chalk')
  })
})
