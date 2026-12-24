// Safari's database refuses a second null in a unique index; the one used in tests, like Chrome's, allows it.
// So these tests check that a null is never stored in the first place.
import { afterEach, beforeEach, expect, it } from 'vitest'
import { exportBackup, restoreBackup } from './backup'
import { WorkoutDB } from './db'
import { ensureSeeded } from './seed'
import { startWorkout } from './session'

let db: WorkoutDB
beforeEach(async () => { db = new WorkoutDB(`k-${Math.random()}`); await ensureSeeded(db) })
afterEach(async () => { await db.delete() })
const nulls = async (d = db) => (await d.workouts.toArray()).filter((w) => 'source_key' in w && w.source_key == null).length
const row = { profile_id: 1, split_day_id: null, started_at: 1, ended_at: 2, notes: '', title: 'Old' }

it('starts workouts without storing an empty source key', async () => {
  await startWorkout(1, null, {}, db); await startWorkout(1, null, {}, db)
  expect(await db.workouts.count()).toBe(2)
  expect(await nulls()).toBe(0)
})

it('drops empty source keys from an older backup and keeps the real ones', async () => {
  const b = await exportBackup(db)
  b.tables.workouts = [{ ...row, id: 1, source_key: null }, { ...row, id: 2, source_key: null }, { ...row, id: 3, source_key: 'hevy-1' }]
  await restoreBackup(JSON.parse(JSON.stringify(b)), db)
  expect(await nulls()).toBe(0)
  expect(await db.workouts.toArray()).toEqual([{ ...row, id: 1 }, { ...row, id: 2 }, { ...row, id: 3, source_key: 'hevy-1' }])
  expect(await db.workouts.where('source_key').equals('hevy-1').count()).toBe(1)
})

it('still refuses the same import twice', async () => {
  await expect(db.workouts.bulkAdd([{ ...row, source_key: 'a' }, { ...row, source_key: 'a' }])).rejects.toThrow()
})
