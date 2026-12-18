import { describe, expect, it } from 'vitest'
import { parseHevyCsv, parseHevyDate } from './hevy'
import { classifyWorkout, dayFromTitle } from './classify'

// Synthetic fixture written from the documented format. Replace with a trimmed copy of the real export.
import csv from './fixtures/hevy_synthetic.csv?raw'

describe('parseHevyDate', () => {
  it('parses Hevy dates as local time', () => {
    expect(new Date(parseHevyDate('8 Dec 2026, 19:30')!)).toEqual(new Date(2026, 11, 8, 19, 30))
    expect(new Date(parseHevyDate('9 Jun 2026, 7:05')!)).toEqual(new Date(2026, 5, 9, 7, 5))
    expect(parseHevyDate('2026-12-08')).toBeNull()
  })
})

describe('parseHevyCsv', () => {
  const r = parseHevyCsv(csv)
  const byTitle = (t: string) => r.workouts.find((w) => w.title === t)!

  it('groups rows into workouts (oldest first) and exercise blocks', () => {
    expect(r.rowCount).toBe(13)
    expect(r.workouts.map((w) => w.title)).toEqual(['Leg Day (No Squats)', 'Late night workout 🌙', 'Pull Day'])
    expect(byTitle('Pull Day').exercises.map((e) => [e.title, e.sets.length])).toEqual([
      ['Pull Up', 2], ['Hammer Curl (Cable)', 2], ['Preacher Curl (Dumbbell)', 1],
    ])
  })
  it('handles the overnight workout', () => {
    const w = byTitle('Late night workout 🌙')
    expect((w.end! - w.start) / 60000).toBe(209)
    expect(w.description).toBe('Long one, gym was empty')
  })
  it('keeps bodyweight as null, fractional pounds, set types and zero-rep sets', () => {
    const pull = byTitle('Pull Day')
    expect(pull.exercises[0].sets[0].weight).toBeNull()
    expect(pull.exercises[1].sets.map((s) => s.type)).toEqual(['normal', 'drop'])
    expect(pull.exercises[1].notes).toBe('Straight Bar')
    expect(pull.exercises[2].sets[0].reps).toBe(0)
    const late = byTitle('Late night workout 🌙')
    expect(late.exercises[0].sets[0].type).toBe('warmup')
    expect(late.exercises[1].sets[0].weight).toBe(12.5)
    expect(late.exercises[2].sets[0].type).toBe('failure')
  })
  it('flags zero-rep sets and assistance notes', () => {
    expect(r.flags.map((f) => f.reason)).toEqual([
      'Preacher Curl (Dumbbell): 0 reps (kept, excluded from stats)',
      'Triceps Dip: notes mention assistance ("70 lb assist"); check whether the weight is load',
    ])
  })
  it('rejects files that are not Hevy exports', () => {
    expect(() => parseHevyCsv('name,weight\nx,1')).toThrow(/Hevy export/)
  })
})

describe('classify', () => {
  const ex = (primary: string, secondary: string[] = [], n = 3) => ({
    primary, secondary, sets: Array.from({ length: n }, () => ({ weight: 100, reps: 8, type: 'normal' as const })),
  })
  it('reads clear titles and ignores auto-names', () => {
    expect(dayFromTitle('Pull Day')).toBe('Pull')
    expect(dayFromTitle('Leg Day (No Squats)')).toBe('Legs')
    expect(dayFromTitle('Chest/Back')).toBe('Upper')
    expect(dayFromTitle('Evening workout 🏋️')).toBeNull()
  })
  it('classifies auto-named workouts by muscle', () => {
    expect(classifyWorkout('Afternoon workout 💪', [ex('chest', ['triceps']), ex('side_delts'), ex('triceps')]).guess).toBe('Push')
    expect(classifyWorkout('Morning workout ☀️', [ex('lats', ['biceps']), ex('biceps')]).guess).toBe('Pull')
    expect(classifyWorkout('Evening workout 🏋️', [ex('quads'), ex('hamstrings'), ex('calves')]).guess).toBe('Legs')
    expect(classifyWorkout('Evening workout 🏋️', [ex('chest'), ex('lats'), ex('side_delts'), ex('biceps')]).guess).toBe('Upper')
  })
  it('lets muscles override a title that contradicts them', () => {
    expect(classifyWorkout('Push', [ex('quads'), ex('hamstrings')]).guess).toBe('Legs')
    expect(classifyWorkout('Upper', [ex('chest'), ex('lats')])).toMatchObject({ guess: 'Upper', reason: 'title+muscles' })
  })
})
