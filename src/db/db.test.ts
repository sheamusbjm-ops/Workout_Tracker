import { afterEach, describe, expect, it } from 'vitest'
import { WorkoutDB, nameKey } from './db'
import { ensureSeeded } from './seed'

let db: WorkoutDB
afterEach(async () => { await db.delete() })

describe('database', () => {
  it('seeds a profile and the PPL/UL split once', async () => {
    db = new WorkoutDB('test-seed')
    await ensureSeeded(db)
    await ensureSeeded(db)
    expect(await db.profiles.count()).toBe(1)
    const profile = await db.profiles.toCollection().first()
    expect(profile?.unit).toBe('lb')
    const days = await db.split_days.where('split_id').equals(profile!.split_id!).sortBy('position')
    expect(days.map((d) => d.label)).toEqual(['Push', 'Pull', 'Legs', 'Upper', 'Lower'])
  })

  it('stores weights exactly as entered', async () => {
    db = new WorkoutDB('test-weights')
    const ids = await db.sets.bulkAdd(
      [22.5, 42.5, 12.5].map((weight, set_index) => ({
        workout_exercise_id: 1, set_index, weight, unit: 'lb' as const, reps: 10,
        type: 'normal' as const, completed: true, rpe: null, distance: null, duration_seconds: null,
      })),
      { allKeys: true },
    )
    const rows = await db.sets.bulkGet(ids)
    expect(rows.map((r) => r?.weight)).toEqual([22.5, 42.5, 12.5])
  })

  it('rejects duplicate workout source keys', async () => {
    db = new WorkoutDB('test-keys')
    const w = { profile_id: 1, split_day_id: null, started_at: 0, ended_at: null, notes: '', title: 'Push', source_key: 'k1' }
    await db.workouts.add(w)
    await expect(db.workouts.add({ ...w })).rejects.toThrow()
  })

  it('normalizes exercise names for matching', () => {
    expect(nameKey('  Kelso  Shrug (Dumbbell) ')).toBe('kelso shrug (dumbbell)')
  })
})

describe('cardio library', () => {
  it('flags cardio and mobility exercises', async () => {
    const { EXERCISE_LIBRARY } = await import('./exerciseLibrary')
    const by = (n: string) => EXERCISE_LIBRARY.find((e) => e.name === n)
    expect(by('Treadmill')?.cardio).toBe('distance')
    expect(by('Yoga')?.cardio).toBe('time')
    expect(by('Bench Press (Barbell)')?.cardio).toBeUndefined()
  })
})
