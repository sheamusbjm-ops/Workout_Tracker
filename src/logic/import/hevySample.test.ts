import { describe, expect, it } from 'vitest'
import { parseHevyCsv } from './hevy'
// Made-up workouts laid out exactly like a Hevy export (newest first). It covers the cases a real export has.
import csv from './fixtures/hevy_sample.csv?raw'

const r = parseHevyCsv(csv)
const find = (title: string) => r.workouts.find((w) => w.title === title)!

describe('Hevy export sample', () => {
  it('reads every row into 6 workouts, oldest first', () => {
    expect(r.rowCount).toBe(41)
    expect(r.workouts).toHaveLength(6)
    expect(r.workouts.reduce((n, w) => n + w.exercises.reduce((m, e) => m + e.sets.length, 0), 0)).toBe(41)
    expect(r.workouts[0].title).toBe('Early bird workout ☀️')
    expect(r.workouts.at(-1)!.title).toBe('Night owl session 🌙')
  })

  it('handles an overnight workout (23:05 to 00:20 next day) and its dropsets', () => {
    const w = find('Night owl session 🌙')
    expect(new Date(w.start)).toEqual(new Date(2025, 2, 3, 23, 5))
    expect((w.end! - w.start) / 60000).toBe(75)
    expect(w.exercises.find((e) => e.title === 'Lat Pulldown (Cable)')!.sets.map((s) => s.type)).toEqual(['normal', 'normal', 'drop'])
  })

  it('imports bodyweight sets as null weight', () => {
    const dips = find('Push A').exercises.find((e) => e.title === 'Triceps Dip')!
    expect(dips.sets.map((s) => [s.weight, s.reps])).toEqual([[null, 12], [null, 11]])
    const chin = find('Upper').exercises.find((e) => e.title === 'chin up (wide grip)')!
    expect(chin.sets.every((s) => s.weight === null)).toBe(true)
  })

  it('keeps fractional pounds exactly', () => {
    const push = find('Push A').exercises.find((e) => e.title === 'Tricep Pushdown (Rope)')!
    expect(push.sets[1].weight).toBe(47.5)
  })

  it('keeps the zero-rep failure set and flags it, plus the assistance note', () => {
    const preacher = find('Pull A').exercises.find((e) => e.title === 'Preacher Curl (Machine)')!
    expect(preacher.sets[0]).toMatchObject({ reps: 0, type: 'failure', weight: 50 })
    expect(r.flags.map((f) => f.reason)).toEqual([
      'Preacher Curl (Machine): 0 reps (kept, excluded from stats)',
      'Triceps Dip: notes mention assistance ("Last set 50 lb assist"); check whether the weight is load',
    ])
  })

  it('stores exercise notes once per block and warm-ups as warm-ups', () => {
    const early = r.workouts[0]
    expect(early.exercises.find((e) => e.title === 'Skullcrusher (EZ Bar)')!.notes).toBe('Elbows tucked')
    expect(find('Legs').exercises[0].sets[0].type).toBe('warmup')
  })
})
