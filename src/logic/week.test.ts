import { describe, expect, it } from 'vitest'
import { daysAgoLabel, startOfWeek, todayIndex, trainedDays } from './week'

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime()

describe('week helpers', () => {
  it('weeks start on Monday', () => {
    // Sat 19 Dec 2026 → Mon 14 Dec
    expect(startOfWeek(at(2026, 12, 19))).toBe(new Date(2026, 11, 14).getTime())
    // a Monday maps to itself, a Sunday to the Monday before
    expect(startOfWeek(at(2026, 12, 14, 0))).toBe(new Date(2026, 11, 14).getTime())
    expect(startOfWeek(at(2026, 12, 20, 23))).toBe(new Date(2026, 11, 14).getTime())
  })

  it('marks the days trained this week only', () => {
    const now = at(2026, 12, 19)
    const days = trainedDays([at(2026, 12, 14, 7), at(2026, 12, 16, 18), at(2026, 12, 16, 19), at(2026, 12, 12)], now)
    expect(days).toEqual([true, false, true, false, false, false, false])
    expect(todayIndex(now)).toBe(5)
  })

  it('says how long ago in plain words', () => {
    const now = at(2026, 12, 19, 9)
    expect(daysAgoLabel(at(2026, 12, 19, 1), now)).toBe('today')
    expect(daysAgoLabel(at(2026, 12, 18, 23), now)).toBe('yesterday')
    expect(daysAgoLabel(at(2026, 12, 15), now)).toBe('4 days ago')
  })
})
