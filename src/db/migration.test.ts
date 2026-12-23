import Dexie from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'
import { exportBackup, exportCsv, restoreBackup } from './backup'
import { WorkoutDB } from './db'
import { getActiveProfile, otherProfiles } from './profile'
import { EMPTY_DETAILS } from './profileDefaults'
import { deleteProfile } from './repo'
import { ensureSeeded } from './seed'

const V3 = {
  profiles: '++id, name',
  exercises: '++id, &name_key, primary_muscle, is_custom',
  splits: '++id, name',
  split_days: '++id, split_id, [split_id+position]',
  split_day_exercises: '++id, split_day_id, exercise_id, [split_day_id+position]',
  workouts: '++id, profile_id, split_day_id, started_at, ended_at, &source_key, [profile_id+started_at]',
  workout_exercises: '++id, workout_id, exercise_id, [workout_id+position]',
  sets: '++id, workout_exercise_id, [workout_exercise_id+set_index]',
  settings: '&key',
  body_weights: '++id, profile_id, &[profile_id+date]',
  workout_reviews: '&workout_id, profile_id, created_at',
}
const TABLES = Object.keys(V3)

/** A device on the previous app version with two lifters, the second one active. */
async function oldDevice(name: string) {
  const old = new Dexie(name)
  old.version(3).stores(V3)
  await old.table('profiles').bulkAdd([{ id: 1, name: 'One', unit: 'lb', split_id: 1 }, { id: 2, name: 'Two', unit: 'kg', split_id: 1 }])
  await old.table('splits').add({ id: 1, name: 'Custom' })
  await old.table('exercises').add({ id: 1, name: 'Row', name_key: 'row', primary_muscle: 'back', secondary_muscles: [], equipment: 'cable', is_custom: true, is_assisted: false, is_lower: false, rest_seconds: null })
  for (const [id, profile_id] of [[1, 1], [2, 1], [3, 2]]) {
    await old.table('workouts').add({ id, profile_id, split_day_id: null, started_at: id * 1000, ended_at: id * 1000 + 5, notes: '', title: `W${id}`, source_key: `k${id}` })
    await old.table('workout_exercises').add({ id, workout_id: id, exercise_id: 1, position: 0, notes: '', variant: null, superset_id: null })
    await old.table('sets').add({ id, workout_exercise_id: id, set_index: 0, weight: 42.5, unit: 'lb', reps: 10, type: 'normal', completed: true, rpe: null, distance: null, duration_seconds: null })
    await old.table('workout_reviews').add({ workout_id: id, profile_id, created_at: 1 })
    await old.table('body_weights').add({ id, profile_id, date: id, weight: 180, unit: 'lb', fat_percent: null })
  }
  await old.table('settings').add({ key: 'activeProfileId', value: 2 })
  const before = Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, await old.table(t).toArray()])))
  old.close()
  return before
}

let db: WorkoutDB
afterEach(async () => { await db.delete() })

describe('upgrading from several lifters to one user', () => {
  it('keeps every row and only adds blank details', async () => {
    const before = await oldDevice('mig-1')
    db = new WorkoutDB('mig-1')
    for (const t of TABLES.filter((x) => x !== 'profiles')) expect(await db.table(t).toArray()).toEqual(before[t])
    expect(await db.profiles.toArray()).toEqual(before.profiles.map((p: object) => ({ ...EMPTY_DETAILS, ...p })))
    expect((await getActiveProfile(db))?.name).toBe('Two')
    expect(await otherProfiles(db)).toEqual([{ id: 1, name: 'One', workouts: 2 }])
  })

  it('leaves the existing program and name alone when the app starts', async () => {
    await oldDevice('mig-2')
    db = new WorkoutDB('mig-2')
    await ensureSeeded(db)
    expect(await db.profiles.count()).toBe(2)
    expect((await getActiveProfile(db))?.split_id).toBe(1)
  })

  it('deletes another lifter only when asked, with all of their data', async () => {
    await oldDevice('mig-3')
    db = new WorkoutDB('mig-3')
    await deleteProfile(1, db)
    expect(await db.workouts.count()).toBe(1)
    expect(await db.sets.count()).toBe(1)
    expect(await db.body_weights.count()).toBe(1)
    expect(await db.workout_reviews.count()).toBe(1)
  })

  it('exports your own sets to CSV and everyone to the JSON backup', async () => {
    await oldDevice('mig-4')
    db = new WorkoutDB('mig-4')
    expect((await exportCsv(db)).trim().split('\n')).toHaveLength(2)
    expect((await exportBackup(db)).tables.workouts).toHaveLength(3)
  })

  it('restores a backup made before profiles had details', async () => {
    const before = await oldDevice('mig-5')
    db = new WorkoutDB('mig-5')
    await restoreBackup({ format: 'workout-tracker-backup', version: 1, exported_at: '', tables: before }, db)
    expect(await db.profiles.get(1)).toEqual({ ...EMPTY_DETAILS, ...before.profiles[0] })
    expect(await db.sets.count()).toBe(3)
  })
})
