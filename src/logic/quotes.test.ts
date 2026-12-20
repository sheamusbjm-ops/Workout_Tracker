import { describe, expect, it } from 'vitest'
import { QUOTES, quoteIndexForDay } from './quotes'

describe('quoteIndexForDay', () => {
  it('is stable within a day and changes the next day', () => {
    const a = quoteIndexForDay(new Date(2026, 11, 20, 1).getTime())
    expect(quoteIndexForDay(new Date(2026, 11, 20, 23).getTime())).toBe(a)
    expect(quoteIndexForDay(new Date(2026, 11, 21, 9).getTime())).toBe((a + 1) % QUOTES.length)
  })
})
