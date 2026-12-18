import { describe, expect, it } from 'vitest'
import { weekStart, weeklyVolume, type VolumeSet } from './volume'

describe('weekStart', () => {
  it('returns local Monday midnight', () => {
    const sunday = new Date(2026, 11, 13, 22, 0).getTime()
    const monday = new Date(2026, 11, 14, 0, 5).getTime()
    expect(new Date(weekStart(sunday))).toEqual(new Date(2026, 11, 7))
    expect(new Date(weekStart(monday))).toEqual(new Date(2026, 11, 14))
  })
})

describe('weeklyVolume', () => {
  const day = new Date(2026, 11, 15, 18).getTime()
  const bench = (o: Partial<VolumeSet> = {}): VolumeSet => ({
    date: day, weight: 135, reps: 8, type: 'normal', primary: 'chest', secondary: ['triceps', 'front_delts'], ...o,
  })
  it('counts primary fully and secondary at half', () => {
    const wk = weeklyVolume([bench(), bench(), bench({ type: 'drop' })]).get(weekStart(day))!
    expect(Object.fromEntries(wk)).toEqual({ chest: 3, triceps: 1.5, front_delts: 1.5 })
  })
  it('excludes warm-ups and zero-rep sets; secondary weight is configurable', () => {
    const wk = weeklyVolume([bench({ type: 'warmup' }), bench({ reps: 0 }), bench()], 0).get(weekStart(day))!
    expect(Object.fromEntries(wk)).toEqual({ chest: 1 })
  })
  it('splits by week', () => {
    const weeks = weeklyVolume([bench(), bench({ date: day - 7 * 86400_000 })])
    expect(weeks.size).toBe(2)
  })
})
