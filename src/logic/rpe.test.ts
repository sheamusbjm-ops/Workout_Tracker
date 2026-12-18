import { describe, expect, it } from 'vitest'
import { highRepWarning, rpeMeaning, RPE_VALUES } from './rpe'

describe('rpe', () => {
  it('offers 6 to 10 in half steps', () => {
    expect(RPE_VALUES[0]).toBe(6)
    expect(RPE_VALUES.at(-1)).toBe(10)
    expect(RPE_VALUES).toHaveLength(9)
  })
  it('explains RPE as reps left', () => {
    expect(rpeMeaning(10)).toBe('Max effort, no reps left')
    expect(rpeMeaning(9)).toBe('1 rep left')
    expect(rpeMeaning(8)).toBe('2 reps left')
    expect(rpeMeaning(8.5)).toBe('1–2 reps left')
    expect(rpeMeaning(6)).toBe('4+ reps left')
  })
})

describe('highRepWarning', () => {
  it('flags working sets above the limit and suggests the increment', () => {
    expect(highRepWarning({ reps: 13, weight: 22.5, type: 'normal' }, 12, 5))
      .toEqual({ reps: 13, limit: 12, suggestedWeight: 27.5 })
    expect(highRepWarning({ reps: 15, weight: 100, type: 'drop' }, 12, 10)?.suggestedWeight).toBe(110)
  })
  it('does not flag sets at or under the limit, warm-ups, or empty reps', () => {
    expect(highRepWarning({ reps: 12, weight: 100, type: 'normal' }, 12, 5)).toBeNull()
    expect(highRepWarning({ reps: 20, weight: 45, type: 'warmup' }, 12, 5)).toBeNull()
    expect(highRepWarning({ reps: null, weight: 45, type: 'normal' }, 12, 5)).toBeNull()
  })
  it('suggests less assistance for assisted lifts, never below zero', () => {
    expect(highRepWarning({ reps: 14, weight: 70, type: 'normal' }, 12, -5)?.suggestedWeight).toBe(65)
    expect(highRepWarning({ reps: 14, weight: 2.5, type: 'normal' }, 12, -5)?.suggestedWeight).toBe(0)
  })
  it('has no weight suggestion for bodyweight sets', () => {
    expect(highRepWarning({ reps: 15, weight: null, type: 'normal' }, 12, 5)?.suggestedWeight).toBeNull()
  })
})
