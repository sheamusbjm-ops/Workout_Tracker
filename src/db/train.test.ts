import { afterEach, beforeEach, expect, it } from 'vitest'
import { WorkoutDB } from './db'
import { ensureSeeded } from './seed'
import * as s from './session'
import { sessionPreview, workoutRecap } from './train'

let db: WorkoutDB
let profileId: number
let pushId: number
beforeEach(async () => {
  db = new WorkoutDB(`t-${Math.random()}`)
  await ensureSeeded(db)
  const p = (await db.profiles.toCollection().first())!
  profileId = p.id
  pushId = (await db.split_days.where({ split_id: p.split_id!, position: 0 }).first())!.id
})
afterEach(async () => { await db.delete() })

const HOUR = 3600_000
async function log(startedAt: number, weight: number, reps: number, minutes = 60) {
  const id = await s.startWorkout(profileId, pushId, { startedAt }, db)
  const we = (await db.workout_exercises.where('workout_id').equals(id).sortBy('position'))[0]
  const sets = await db.sets.where('workout_exercise_id').equals(we.id).sortBy('set_index')
  for (const x of sets.slice(0, 2)) await s.updateSet(x.id, { weight, reps, completed: true }, db)
  await s.finishWorkout(id, startedAt + minutes * 60_000, db)
  return id
}

it('previews a first session without making up a previous result', async () => {
  const p = await sessionPreview(profileId, pushId, 'lb', HOUR, db)
  expect(p.rows.length).toBe(6)
  expect(p.rows.every((r) => r.previous === null)).toBe(true)
  expect(p.lastMinutes).toBeNull()
  expect(await db.workouts.count()).toBe(0) // looking starts nothing
})

it('previews exactly the sets the workout then starts with', async () => {
  await log(HOUR, 135, 8)
  const p = await sessionPreview(profileId, pushId, 'lb', 50 * HOUR, db)
  expect(p.rows[0]).toMatchObject({ sets: 2, previous: { weight: 135, reps: 8, unit: 'lb' } })
  expect(p.rows[1].previous).toBeNull()
  expect(p.lastMinutes).toBe(60)
  const id = await s.startWorkout(profileId, pushId, { startedAt: 50 * HOUR }, db)
  const wes = await db.workout_exercises.where('workout_id').equals(id).primaryKeys()
  expect(await db.sets.where('workout_exercise_id').anyOf(wes).count()).toBe(p.sets)
})

it('leaves out the length of a workout that was left open', async () => {
  await log(HOUR, 135, 8, 14 * 60)
  expect((await sessionPreview(profileId, pushId, 'lb', 50 * HOUR, db)).lastMinutes).toBeNull()
})

it('recaps each exercise against the session before it, not a later one', async () => {
  const first = await log(HOUR, 135, 8)
  const second = await log(50 * HOUR, 140, 8)
  await log(99 * HOUR, 200, 8)
  expect((await workoutRecap(first, db))[0]).toMatchObject({ previous: null, change: { kind: 'first' } })
  const [row] = await workoutRecap(second, db)
  expect(row).toMatchObject({ previous: { weight: 135 }, current: { weight: 140 }, change: { kind: 'weight', delta: 5 } })
  expect(row.sets).toHaveLength(2)
  expect(await workoutRecap(12345, db)).toEqual([])
})
