import { describe, expect, it } from 'vitest'
import { fatigueAt, hoursUntilRecovered, loadsByWorkout, muscleStats, recoveryHours, recoveryPct, volumeStatus, type MuscleSet } from './muscleStats'

const now = new Date(2026, 11, 17, 18).getTime() // Thursday
const H = 3600_000
const set = (o: Partial<MuscleSet> = {}): MuscleSet => ({
  date: now - 2 * H, weight: 100, reps: 10, type: 'normal', primary: 'chest', secondary: ['triceps'],
  workoutId: 1, exerciseId: 1, exerciseName: 'Bench', ...o,
})

describe('recovery model', () => {
  it('scales recovery time with load, clamped to 2–5 days', () => {
    expect(recoveryHours(1)).toBe(48)
    expect(recoveryHours(4)).toBe(76)
    expect(recoveryHours(20)).toBe(120)
  })
  it('fades fatigue linearly to zero', () => {
    expect(fatigueAt([{ date: now, load: 4 }], now)).toBe(4)
    expect(fatigueAt([{ date: now - 38 * H, load: 4 }], now)).toBeCloseTo(2, 5)
    expect(fatigueAt([{ date: now - 100 * H, load: 4 }], now)).toBe(0)
  })
  it('maps fatigue to a 0–100 recovery', () => {
    expect(recoveryPct(0)).toBe(100)
    expect(recoveryPct(4)).toBe(50)
    expect(recoveryPct(12)).toBe(0)
  })
  it('estimates hours until 90% recovered', () => {
    expect(hoursUntilRecovered([], now)).toBe(0)
    const h = hoursUntilRecovered([{ date: now, load: 8 }], now)
    expect(recoveryPct(fatigueAt([{ date: now, load: 8 }], now + h * H))).toBeGreaterThanOrEqual(90)
    expect(recoveryPct(fatigueAt([{ date: now, load: 8 }], now + (h - 1) * H))).toBeLessThan(90)
  })
})

describe('loadsByWorkout', () => {
  it('weights secondary muscles and skips warm-ups', () => {
    const w = loadsByWorkout([set(), set(), set({ type: 'warmup' })]).get(1)!
    expect(Object.fromEntries(w.loads)).toEqual({ chest: 2, triceps: 1 })
  })
})

describe('muscleStats', () => {
  const sets = [
    set(), set(), set(), set(),
    set({ primary: 'lats', secondary: ['biceps'], exerciseName: 'Pulldown', workoutId: 2, date: now - 3 * 24 * H }),
    set({ primary: 'lats', secondary: ['biceps'], exerciseName: 'Pulldown', workoutId: 2, date: now - 3 * 24 * H }),
    set({ workoutId: 3, date: now - 10 * 24 * H }),
  ]
  const stats = muscleStats(['chest', 'lats', 'biceps', 'quads'], sets, now)
  it('computes recovery, focus and weekly sets', () => {
    const chest = stats.get('chest')!
    expect(chest.recovery).toBeLessThan(60)
    expect(chest.thisWeek).toBe(4)
    expect(chest.lastFocus).toBe(67) // 4 of 6 weighted sets
    expect(chest.topExercises).toEqual([{ name: 'Bench', sets: 5 }])
    expect(chest.trend).toHaveLength(8)
    expect(chest.avgWeek).toBe(0.3) // 1 set in the 4 weeks before this one
  })
  it('treats untrained muscles as fresh', () => {
    const q = stats.get('quads')!
    expect(q).toMatchObject({ recovery: 100, readyInHours: 0, lastTrained: null, thisWeek: 0, focus: 0 })
  })
  it('is mostly recovered three days after a light session', () => {
    expect(stats.get('lats')!.recovery).toBeGreaterThan(90)
    expect(stats.get('biceps')!.lastFocus).toBe(33)
  })
})

describe('volumeStatus', () => {
  it('uses the 10–20 set guideline', () => {
    expect(volumeStatus(6)).toBe('low')
    expect(volumeStatus(14)).toBe('good')
    expect(volumeStatus(24)).toBe('high')
  })
})
