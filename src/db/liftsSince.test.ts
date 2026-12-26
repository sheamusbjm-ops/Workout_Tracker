import { afterEach, beforeEach, expect, it } from 'vitest'
import { WorkoutDB } from './db'
import { exerciseSessions, liftsSince } from './queries'
import { ensureSeeded } from './seed'
import * as s from './session'

const DAY = 86_400_000
let db: WorkoutDB, profileId: number, dayId: number
beforeEach(async () => {
  db = new WorkoutDB(`t-${Math.random()}`)
  await ensureSeeded(db)
  const p = (await db.profiles.toCollection().first())!
  profileId = p.id
  dayId = (await db.split_days.where({ split_id: p.split_id!, position: 0 }).first())!.id
})
afterEach(() => db.delete())

async function log(startedAt: number, finish = true) {
  const id = await s.startWorkout(profileId, dayId, { startedAt }, db)
  for (const we of await db.workout_exercises.where('workout_id').equals(id).toArray()) {
    for (const x of await db.sets.where('workout_exercise_id').equals(we.id).toArray()) await s.updateSet(x.id, { weight: 100, reps: 8, completed: true }, db)
  }
  if (finish) await s.finishWorkout(id, startedAt + 3600_000, db)
}

it('gives the same sessions as reading one lift in full, for that stretch only', async () => {
  for (const d of [10, 60, 70, 80]) await log(d * DAY)
  await log(85 * DAY, false) // still open
  const lifts = await liftsSince(profileId, 50 * DAY, db)
  expect(lifts.length).toBeGreaterThan(1)
  for (const { exercise, sessions } of lifts) {
    const full = (await exerciseSessions(exercise.id, profileId, db)).filter((x) => x.date >= 50 * DAY).sort((a, b) => a.date - b.date)
    expect(sessions).toEqual(full)
    expect(sessions.map((x) => x.date / DAY)).toEqual([60, 70, 80])
  }
})

it('is empty with nothing logged', async () => {
  expect(await liftsSince(profileId, 0, db)).toEqual([])
})
