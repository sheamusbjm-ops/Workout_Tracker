import { describe, expect, it } from 'vitest'
import { EXERCISE_LIBRARY } from '../db/exerciseLibrary'
import { balanceOf, checkUpgrade, countsToward, gymItem, levelOf, stageFor, workoutCounts, type GymLine, type GymSet, type GymWorkout } from './gym'

const rack = gymItem('dumbbell-rack')!
const set = (more: Partial<GymSet> = {}): GymSet => ({ weight: 50, reps: 10, type: 'normal', completed: true, ...more })
const w = (equipment: 'dumbbell' | 'barbell', ...sets: GymSet[]): GymWorkout => [{ exercise: { name: 'X', equipment }, sets }]
const earned = (n: number): GymLine[] => Array.from({ length: n }, () => ({ kind: 'workout', amount: 25, item: null, level: null }))
const unlock: GymLine = { kind: 'unlock', amount: 0, item: 'dumbbell-rack', level: 1 }

describe('what counts', () => {
  it('needs a finished working set of the right kind', () => {
    expect(countsToward(rack, w('dumbbell', set()))).toBe(true)
    expect(countsToward(rack, w('barbell', set()))).toBe(false)
    expect(countsToward(rack, w('dumbbell', set({ type: 'warmup' }), set({ completed: false }), set({ reps: 0 })))).toBe(false)
    expect(workoutCounts([])).toBe(false)
    expect(workoutCounts([{ exercise: { name: 'Run', equipment: 'other', cardio: 'distance' }, sets: [set({ weight: null, reps: null, duration_seconds: 600 })] }])).toBe(true)
  })
  it('recognizes pressing and squats in the exercise list by name', () => {
    const names = (id: string) => EXERCISE_LIBRARY.filter((e) => gymItem(id)!.matches(e)).map((e) => e.name)
    expect(names('bench')).toEqual(expect.arrayContaining(['Bench Press (Barbell)', 'Chest Press (Machine)', 'Push Up', 'Diamond Push Up']))
    expect(names('bench').filter((n) => /pushdown|push down|overhead|shoulder|leg|calf|fly/i.test(n))).toEqual([])
    expect(names('power-rack')).toEqual(expect.arrayContaining(['Squat (Barbell)', 'Goblet Squat', 'Sissy Squat']))
    expect(names('power-rack')).not.toContain('Leg Press (Machine)')
  })
  it('moves the room on at 10, 30 and 50 workouts', () => {
    expect([0, 9, 10, 29, 30, 50, 400].map(stageFor)).toEqual([0, 0, 1, 1, 2, 3, 3])
  })
})

describe('checkUpgrade', () => {
  it('goes one level at a time and only with enough coins', () => {
    expect(checkUpgrade(earned(3), rack, 2)).toEqual({ ok: false, why: 'locked' })
    expect(checkUpgrade([...earned(2), unlock], rack, 2)).toEqual({ ok: false, why: 'short' })
    expect(checkUpgrade([...earned(3), unlock], rack, 2)).toEqual({ ok: true, cost: 60 })
    expect(checkUpgrade([...earned(30), unlock], rack, 3)).toEqual({ ok: false, why: 'skips' })
    expect(checkUpgrade([...earned(30), unlock], rack, 4)).toEqual({ ok: false, why: 'unknown' })
    const after: GymLine[] = [...earned(3), unlock, { kind: 'upgrade', amount: -60, item: 'dumbbell-rack', level: 2 }]
    expect([balanceOf(after), levelOf(after, 'dumbbell-rack')]).toEqual([15, 2])
    expect(checkUpgrade(after, rack, 2)).toEqual({ ok: false, why: 'owned' })
  })
})
