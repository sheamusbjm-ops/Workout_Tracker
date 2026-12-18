import { describe, expect, it } from 'vitest'
import { bestReps, convert, epley, prHistory, sessionPoints, type ProgressSession } from './progress'

describe('epley', () => {
  it('matches the Epley formula and treats singles as 1RM', () => {
    expect(epley(100, 10)).toBeCloseTo(133.33, 2)
    expect(epley(225, 1)).toBe(225)
    expect(epley(100, 0)).toBe(0)
  })
})

describe('convert', () => {
  it('converts only for comparison', () => {
    expect(convert(100, 'kg', 'lb')).toBeCloseTo(220.46, 2)
    expect(convert(22.5, 'lb', 'lb')).toBe(22.5)
  })
})

const s = (workoutId: number, date: number, sets: ProgressSession['sets']): ProgressSession => ({ workoutId, date, variant: null, sets })

describe('sessionPoints', () => {
  it('takes the best e1RM and heaviest set per session, ignoring warm-ups and zero-rep sets', () => {
    const pts = sessionPoints([
      s(2, 200, [{ weight: 30, unit: 'lb', reps: 0, type: 'normal' }, { weight: 25, unit: 'lb', reps: 8, type: 'normal' }]),
      s(1, 100, [
        { weight: 135, unit: 'lb', reps: 10, type: 'warmup' },
        { weight: 100, unit: 'lb', reps: 10, type: 'normal' },
        { weight: 110, unit: 'lb', reps: 5, type: 'normal' },
        { weight: 80, unit: 'lb', reps: 15, type: 'drop' },
      ]),
    ], 'lb')
    expect(pts.map((p) => p.workoutId)).toEqual([1, 2])
    expect(pts[0]).toMatchObject({ e1rm: 133.3, topWeight: 110, topReps: 5 })
    expect(pts[1]).toMatchObject({ topWeight: 25, topReps: 8 })
  })
  it('skips bodyweight-only sessions', () => {
    expect(sessionPoints([s(1, 1, [{ weight: null, unit: 'lb', reps: 10, type: 'normal' }])], 'lb')).toEqual([])
    expect(bestReps([s(1, 1, [{ weight: null, unit: 'lb', reps: 10, type: 'normal' }])])).toEqual([{ date: 1, reps: 10 }])
  })
})

describe('prHistory', () => {
  it('records each new best', () => {
    const prs = prHistory([
      { workoutId: 1, date: 1, variant: null, e1rm: 100, topWeight: 80, topReps: 8 },
      { workoutId: 2, date: 2, variant: null, e1rm: 98, topWeight: 85, topReps: 5 },
      { workoutId: 3, date: 3, variant: null, e1rm: 105, topWeight: 85, topReps: 7 },
    ])
    expect(prs.map((p) => `${p.kind}:${p.workoutId}`)).toEqual(['e1rm:1', 'weight:1', 'weight:2', 'e1rm:3'])
  })
})
