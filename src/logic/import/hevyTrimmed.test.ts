import { describe, expect, it } from 'vitest'
import { parseHevyCsv } from './hevy'
// Trimmed copy of the real Hevy export (6 of 66 workouts, rows unchanged, newest first as exported).
import csv from './fixtures/hevy_trimmed.csv?raw'

const r = parseHevyCsv(csv)
const find = (title: string, start: string) =>
  r.workouts.find((w) => w.title === title && new Date(w.start).toDateString() === new Date(start).toDateString())!

describe('real Hevy export (trimmed)', () => {
  it('reads every row into 6 workouts, oldest first', () => {
    expect(r.rowCount).toBe(73)
    expect(r.workouts).toHaveLength(6)
    expect(r.workouts.reduce((n, w) => n + w.exercises.reduce((m, e) => m + e.sets.length, 0), 0)).toBe(73)
    expect(r.workouts[0].title).toBe('Morning workout ☀️')
    expect(r.workouts.at(-1)!.title).toBe('Late night workout 🌙')
  })

  it('handles the overnight workout (22:11 to 01:40 next day) and its dropsets', () => {
    const w = find('Late night workout 🌙', '2026-10-26T12:00')
    expect(new Date(w.start)).toEqual(new Date(2026, 9, 26, 22, 11))
    expect((w.end! - w.start) / 60000).toBe(209)
    expect(w.exercises.find((e) => e.title === 'Lat Pulldown (Cable)')!.sets.map((s) => s.type)).toEqual(['normal', 'normal', 'drop'])
  })

  it('imports bodyweight sets as null weight', () => {
    const dips = find('Push', '2026-10-12T12:00').exercises.find((e) => e.title === 'Triceps Dip')!
    expect(dips.sets.map((s) => [s.weight, s.reps])).toEqual([[null, 10], [null, 10]])
    const pullUp = find('Chest/Back', '2026-07-02T12:00').exercises.find((e) => e.title === 'pull up (neutral grip)')!
    expect(pullUp.sets.every((s) => s.weight === null)).toBe(true)
  })

  it('keeps fractional pounds exactly', () => {
    const push = find('Push', '2026-10-12T12:00').exercises.find((e) => e.title === 'Tricep Pushdown (V Bar)')!
    expect(push.sets[1].weight).toBe(72.5)
  })

  it('keeps the zero-rep failure set and flags it, plus the assistance note', () => {
    const preacher = find('Pull Day', '2026-09-15T12:00').exercises.find((e) => e.title === 'Preacher Curl (Dumbbell)')!
    expect(preacher.sets[0]).toMatchObject({ reps: 0, type: 'failure', weight: 15 })
    expect(r.flags.map((f) => f.reason)).toEqual([
      'Preacher Curl (Dumbbell): 0 reps (kept, excluded from stats)',
      'Triceps Dip: notes mention assistance ("Second ser 70 lb assist"); check whether the weight is load',
    ])
  })

  it('stores exercise notes once per block and warm-ups as warm-ups', () => {
    const morning = r.workouts[0]
    expect(morning.exercises.find((e) => e.title === 'Skullcrusher (Dumbbell)')!.notes).toBe('Cheat Incline')
    const legs = find('Leg Day (No Squats)', '2026-09-11T12:00')
    expect(legs.exercises[0].sets[0].type).toBe('warmup')
  })
})
