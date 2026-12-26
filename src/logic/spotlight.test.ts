import { describe, expect, it } from 'vitest'
import type { SessionPoint } from './progress'
import { spotlight } from './spotlight'

const DAY = 86_400_000, NOW = 100 * DAY
const p = (daysAgo: number, topWeight: number, topReps = 8, variant: string | null = null): SessionPoint =>
  ({ workoutId: daysAgo, date: NOW - daysAgo * DAY, variant, topWeight, topReps, e1rm: topWeight * (1 + topReps / 30) })
const lift = (id: number, points: SessionPoint[]) => ({ id, name: `Lift ${id}`, points })

describe('spotlight', () => {
  it('needs three sessions in the last six weeks', () => {
    expect(spotlight([], NOW, 'lb')).toBeNull()
    expect(spotlight([lift(1, [p(60, 100), p(50, 105), p(9, 110), p(2, 115)])], NOW, 'lb')).toBeNull()
  })
  it('picks the lift that grew most', () => {
    const s = spotlight([lift(1, [p(20, 100), p(10, 100), p(1, 105)]), lift(2, [p(20, 50), p(10, 55), p(1, 60)])], NOW, 'lb')
    expect(s).toMatchObject({ exerciseId: 2, note: 'Up 10 lb in six weeks' })
  })
  it('picks the lift done most often when none grew', () => {
    const s = spotlight([lift(1, [p(20, 100), p(10, 100), p(1, 90)]), lift(2, [p(30, 50), p(20, 50), p(10, 50), p(1, 50)])], NOW, 'lb')
    expect(s).toMatchObject({ exerciseId: 2, note: 'Same weight and reps, holding steady' })
  })
  it('compares one machine only', () => {
    expect(spotlight([lift(1, [p(20, 100, 8, 'A'), p(10, 40, 8, 'B'), p(1, 45, 8, 'B')])], NOW, 'lb')).toBeNull()
  })
  it('says plainly what changed', () => {
    const note = (a: SessionPoint, b: SessionPoint) => spotlight([lift(1, [a, p(10, 100), b])], NOW, 'kg')!.note
    expect(note(p(20, 100, 8), p(1, 100, 9))).toBe('1 more rep at the same weight')
    expect(note(p(20, 100, 8), p(1, 100, 6))).toBe('2 fewer reps at the same weight')
    expect(note(p(20, 100), p(1, 97.5))).toBe('2.5 kg lighter than your first session here')
  })
})
