import { describe, expect, it } from 'vitest'
import { buildSessionPlan, newSetFrom, nextSetType, stepWeight } from './prefill'

describe('buildSessionPlan', () => {
  it('copies every set from last time and blanks exercises never done', () => {
    const last = new Map([[1, {
      variant: 'Cable stack B',
      sets: [
        { weight: 135, unit: 'lb' as const, reps: 5, type: 'warmup' as const },
        { weight: 22.5, unit: 'lb' as const, reps: 10, type: 'normal' as const },
      ],
    }]])
    const plan = buildSessionPlan([{ exercise_id: 1, target_sets: 3 }, { exercise_id: 2, target_sets: 2 }], last, 'lb')
    expect(plan[0]).toEqual({ exercise_id: 1, variant: 'Cable stack B', sets: last.get(1)!.sets })
    expect(plan[0].sets[0]).not.toBe(last.get(1)!.sets[0])
    expect(plan[1].sets).toEqual([
      { weight: null, unit: 'lb', reps: null, type: 'normal' },
      { weight: null, unit: 'lb', reps: null, type: 'normal' },
    ])
  })
  it('keeps plan order', () => {
    const plan = buildSessionPlan([{ exercise_id: 9, target_sets: 1 }, { exercise_id: 3, target_sets: 1 }], new Map(), 'kg')
    expect(plan.map((p) => p.exercise_id)).toEqual([9, 3])
  })
})

describe('stepWeight', () => {
  it('steps fractional plate weights exactly', () => {
    expect(stepWeight(22.5, 5)).toBe(27.5)
    expect(stepWeight(42.5, -2.5)).toBe(40)
    expect(stepWeight(0.1, 0.2)).toBe(0.3)
  })
  it('treats bodyweight (null) as 0 and never goes negative', () => {
    expect(stepWeight(null, 5)).toBe(5)
    expect(stepWeight(2.5, -5)).toBe(0)
  })
})

describe('set helpers', () => {
  it('cycles set types', () => {
    expect(nextSetType('normal')).toBe('warmup')
    expect(nextSetType('failure')).toBe('normal')
  })
  it('copies the previous set but not its warm-up type', () => {
    expect(newSetFrom({ weight: 95, unit: 'lb', reps: 8, type: 'warmup' }, 'lb').type).toBe('normal')
    expect(newSetFrom(undefined, 'kg')).toEqual({ weight: null, unit: 'kg', reps: null, type: 'normal' })
  })
})

describe('cardio sets', () => {
  it('copy time and distance into the next set', () => {
    const next = newSetFrom({ weight: null, unit: 'lb', reps: null, type: 'normal', distance: 2, duration_seconds: 1200 }, 'lb')
    expect(next).toMatchObject({ distance: 2, duration_seconds: 1200 })
  })
})
