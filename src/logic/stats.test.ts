import { describe, expect, it } from 'vitest'
import { isWorkingSet, summarize } from './stats'

describe('isWorkingSet', () => {
  it('excludes warm-ups, zero-rep sets and unticked sets', () => {
    expect(isWorkingSet({ weight: 100, reps: 5, type: 'normal' })).toBe(true)
    expect(isWorkingSet({ weight: 100, reps: 5, type: 'drop' })).toBe(true)
    expect(isWorkingSet({ weight: 100, reps: 5, type: 'failure' })).toBe(true)
    expect(isWorkingSet({ weight: 100, reps: 5, type: 'warmup' })).toBe(false)
    expect(isWorkingSet({ weight: 30, reps: 0, type: 'normal' })).toBe(false)
    expect(isWorkingSet({ weight: 100, reps: 5, type: 'normal', completed: false })).toBe(false)
  })
})

describe('summarize', () => {
  it('counts sets and load volume; bodyweight counts as a set with no volume', () => {
    expect(summarize([
      { weight: 22.5, reps: 10, type: 'normal' },
      { weight: 45, reps: 10, type: 'warmup' },
      { weight: null, reps: 8, type: 'normal' },
    ])).toEqual({ workingSets: 2, volume: 225 })
  })
  it('ignores assisted weight', () => {
    expect(summarize([{ weight: 70, reps: 8, type: 'normal' }], () => true)).toEqual({ workingSets: 1, volume: 0 })
  })
})
