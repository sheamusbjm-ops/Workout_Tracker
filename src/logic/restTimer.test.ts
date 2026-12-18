import { describe, expect, it } from 'vitest'
import { adjustRest, formatClock, remainingSeconds, startRest } from './restTimer'

describe('rest timer', () => {
  it('counts down from the configured time', () => {
    const t = startRest(1000, 90)
    expect(remainingSeconds(t, 1000)).toBe(90)
    expect(remainingSeconds(t, 1000 + 89_500)).toBe(1)
    expect(remainingSeconds(t, 1000 + 95_000)).toBe(0)
  })
  it('adds and removes time without going below zero', () => {
    const t = startRest(0, 60)
    expect(remainingSeconds(adjustRest(t, 0, 15), 0)).toBe(75)
    expect(remainingSeconds(adjustRest(t, 50_000, -30), 50_000)).toBe(0)
  })
  it('formats as m:ss', () => {
    expect(formatClock(125)).toBe('2:05')
    expect(formatClock(0)).toBe('0:00')
  })
})
