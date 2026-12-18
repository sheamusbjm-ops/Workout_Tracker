import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WorkoutDB } from './db'
import { ensureSeeded } from './seed'
import { startWorkout, updateSet, finishWorkout } from './session'
import { exportBackup, exportCsv, restoreBackup, validateBackup, workoutsSinceBackup } from './backup'
import { parseCsvRecords } from '../logic/csv'

let db: WorkoutDB, other: WorkoutDB
beforeEach(async () => {
  db = new WorkoutDB(`b-${Math.random()}`); other = new WorkoutDB(`o-${Math.random()}`)
  await ensureSeeded(db)
  const p = (await db.profiles.toCollection().first())!
  const day = (await db.split_days.toCollection().first())!
  const id = await startWorkout(p.id, day.id, { startedAt: Date.UTC(2026, 11, 8, 19, 30) }, db)
  const we = (await db.workout_exercises.where('workout_id').equals(id).first())!
  const s = (await db.sets.where('workout_exercise_id').equals(we.id).first())!
  await updateSet(s.id, { weight: 42.5, reps: 10, completed: true, rpe: 8 }, db)
  await finishWorkout(id, Date.UTC(2026, 11, 8, 20, 30), db)
})
afterEach(async () => { await db.delete(); await other.delete() })

describe('backup', () => {
  it('round-trips every table through JSON exactly', async () => {
    const backup = JSON.parse(JSON.stringify(await exportBackup(db)))
    await ensureSeeded(other)
    await restoreBackup(backup, other)
    const again = await exportBackup(other)
    expect(again.tables).toEqual(backup.tables)
    expect((await other.sets.toArray())[0].weight).toBe(42.5)
  })
  it('rejects files that are not backups', () => {
    expect(() => validateBackup({ hello: 1 })).toThrow(/not a Workout Tracker backup/)
    expect(() => validateBackup({ format: 'workout-tracker-backup', version: 1, tables: {} })).toThrow(/missing/)
  })
  it('exports a CSV row per set', async () => {
    const rows = parseCsvRecords(await exportCsv(db))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ exercise: 'Bench Press (Barbell)', weight: '42.5', unit: 'lb', reps: '10', rpe: '8', split_day: 'Push', start_time: '2026-12-08T19:30:00.000Z' })
  })
  it('counts workouts since the last backup', async () => {
    expect(await workoutsSinceBackup(null, db)).toBe(1)
    expect(await workoutsSinceBackup(Date.UTC(2026, 11, 9), db)).toBe(0)
  })
})
