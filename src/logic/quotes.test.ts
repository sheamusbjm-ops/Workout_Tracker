import { describe, expect, it } from 'vitest'
import { QUOTES, quoteIndexForDay } from './quotes'

describe('quoteIndexForDay', () => {
  it('is stable within a day and changes the next day', () => {
    const a = quoteIndexForDay(new Date(2026, 11, 20, 1).getTime())
    expect(quoteIndexForDay(new Date(2026, 11, 20, 23).getTime())).toBe(a)
    expect(quoteIndexForDay(new Date(2026, 11, 21, 9).getTime())).toBe((a + 1) % QUOTES.length)
  })
})

describe('QUOTES', () => {
  it('has no duplicates and stays short enough for the home card', () => {
    const texts = QUOTES.map((q) => q.text)
    expect(new Set(texts).size).toBe(texts.length)
    for (const t of texts) expect(t.length).toBeLessThanOrEqual(130)
  })
  it('names a real person and a page to check for each, and never the same person two days in a row', () => {
    QUOTES.forEach((q, i) => {
      expect(q.source).toMatch(/^https:\/\/\S+$/)
      expect(q.by).not.toMatch(/unknown|folklore|sort of|r\//i)
      expect(q.by).not.toBe(QUOTES[(i + 1) % QUOTES.length].by)
    })
  })
})
