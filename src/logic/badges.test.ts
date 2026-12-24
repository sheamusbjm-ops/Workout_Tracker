import { describe, expect, it } from 'vitest'
import { earnedBadges, longestGoalRun, type HistoryLift, type HistoryWorkout } from './badges'

const DAY = 86_400_000
const MON = new Date(2026, 9, 5, 18).getTime()
const lift = (exerciseId: number, weight: number | null, reps: number, more: Partial<HistoryLift> = {}, set = {}): HistoryLift =>
  ({ exerciseId, variant: null, exercise: { name: 'X', equipment: 'barbell' }, sets: [{ weight, reps, unit: 'lb', type: 'normal', completed: true, ...set }], ...more })
const done = (day: number, lifts: HistoryLift[], shea = true): HistoryWorkout => ({ at: MON + day * DAY, shea, lifts })
const badges = (...h: HistoryWorkout[]) => earnedBadges(h, null)

describe('New PR', () => {
  it('needs an earlier result and a better one', () => {
    expect(badges(done(0, [lift(1, 100, 8)]))).toEqual([])
    expect(badges(done(0, [lift(1, 100, 8)]), done(2, [lift(1, 100, 8)]))).toEqual([])
    expect(badges(done(0, [lift(1, 100, 8)]), done(2, [lift(1, 95, 12)]))).toEqual([])
    expect(badges(done(0, [lift(1, 100, 8)]), done(2, [lift(1, 100, 9)]))).toEqual(['pr'])
    expect(badges(done(2, [lift(1, 105, 5)]), done(0, [lift(1, 100, 8)]))).toEqual(['pr']) // order in the list doesn't matter
  })
  it('has to beat imported history, which can’t earn it itself', () => {
    expect(badges(done(0, [lift(1, 100, 8)], false), done(2, [lift(1, 110, 8)], false))).toEqual([])
    expect(badges(done(0, [lift(1, 150, 8)], false), done(2, [lift(1, 100, 8)]), done(4, [lift(1, 110, 8)]))).toEqual([])
    expect(badges(done(0, [lift(1, 100, 8)], false), done(2, [lift(1, 110, 8)]))).toEqual(['pr'])
  })
  it('ignores warm-ups, open sets, other machines and cardio, and counts less help on assisted lifts', () => {
    const first = done(0, [lift(1, 100, 8)])
    expect(badges(first, done(2, [lift(1, 200, 8, {}, { type: 'warmup' })]))).toEqual([])
    expect(badges(first, done(2, [lift(1, 200, 8, {}, { completed: false })]))).toEqual([])
    expect(badges(first, done(2, [lift(1, 200, 8, { variant: 'Left machine' })]))).toEqual([])
    const run = { exercise: { name: 'Run', equipment: 'other', cardio: 'time' } } as const
    expect(badges(done(0, [lift(1, null, 0, run, { duration_seconds: 60 })]), done(1, [lift(1, null, 0, run, { duration_seconds: 90 })]))).toEqual([])
    const help = { exercise: { name: 'Pull Up (Assisted)', equipment: 'machine', is_assisted: true } } as const
    expect(badges(done(0, [lift(1, 70, 8, help)]), done(2, [lift(1, 80, 8, help)]))).toEqual([])
    expect(badges(done(0, [lift(1, 70, 8, help)]), done(2, [lift(1, 60, 8, help)]))).toEqual(['pr'])
  })
  it('compares pounds and kilos fairly', () => {
    expect(badges(done(0, [lift(1, 100, 8)]), done(2, [lift(1, 45, 8, {}, { unit: 'kg' })]))).toEqual([])
    expect(badges(done(0, [lift(1, 100, 8)]), done(2, [lift(1, 50, 8, {}, { unit: 'kg' })]))).toEqual(['pr'])
  })
})

it('First try is for a new exercise after the very first workout', () => {
  expect(badges(done(0, [lift(1, 100, 8), lift(2, 50, 8)]))).toEqual([])
  expect(badges(done(0, [lift(1, 100, 8)]), done(2, [lift(2, 50, 8)]))).toEqual(['first'])
  expect(badges(done(0, [lift(1, 100, 8), lift(2, 50, 8)], false), done(2, [lift(2, 50, 8)]))).toEqual([])
  expect(badges(done(0, [lift(1, 100, 8)]), done(2, [lift(2, 50, 8)], false))).toEqual([])
})

describe('Workout streak', () => {
  const at = (...days: number[]) => days.map((d) => MON + d * DAY)
  it('counts weeks in a row that reach the goal', () => {
    expect(longestGoalRun(at(0, 2, 4, 7, 9, 11), 3)).toBe(2)
    expect(longestGoalRun(at(0, 2, 4, 7, 9), 3)).toBe(1)
    expect(longestGoalRun(at(0, 2, 4, 14, 16, 18), 3)).toBe(1) // a week off in between
    expect(longestGoalRun([...at(0, 2), MON + 3600_000], 3)).toBe(0) // twice in a day is one day
    expect(longestGoalRun([], 3)).toBe(0)
  })
  it('holds when the clocks change', () => {
    const nov = [new Date(2026, 9, 27, 18), new Date(2026, 10, 3, 18), new Date(2026, 10, 10, 18)].map(Number)
    expect(longestGoalRun(nov, 1)).toBe(3)
  })
  it('needs a goal, and only counts workouts done in SHEA', () => {
    const weeks = (shea: boolean) => [0, 2, 7, 9].map((d) => done(d, [lift(1, 100, 8)], shea))
    expect(earnedBadges(weeks(true), 2)).toEqual(['streak'])
    expect(earnedBadges(weeks(true), null)).toEqual([])
    expect(earnedBadges(weeks(false), 2)).toEqual([])
  })
})
