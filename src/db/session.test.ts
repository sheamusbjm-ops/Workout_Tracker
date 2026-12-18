import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WorkoutDB } from './db'
import { ensureSeeded } from './seed'
import * as s from './session'

let db: WorkoutDB
let profileId: number
let pushId: number
beforeEach(async () => {
  db = new WorkoutDB(`s-${Math.random()}`)
  await ensureSeeded(db)
  const p = (await db.profiles.toCollection().first())!
  profileId = p.id
  pushId = (await db.split_days.where({ split_id: p.split_id!, position: 0 }).first())!.id
})
afterEach(async () => { await db.delete() })

async function setsOf(workoutId: number) {
  const wes = await db.workout_exercises.where('workout_id').equals(workoutId).sortBy('position')
  return Promise.all(wes.map(async (we) => ({ we, sets: await db.sets.where('workout_exercise_id').equals(we.id).sortBy('set_index') })))
}

describe('session', () => {
  it('starts a first session from the plan with blank sets', async () => {
    const id = await s.startWorkout(profileId, pushId, { startedAt: 1000 }, db)
    const ex = await setsOf(id)
    expect(ex.length).toBe(6)
    expect(ex[0].sets).toHaveLength(3)
    expect(ex[0].sets[0]).toMatchObject({ weight: null, reps: null, completed: false, unit: 'lb' })
    expect((await s.activeWorkout(profileId, db))?.id).toBe(id)
  })

  it('pre-fills from last time and drops unticked sets on finish', async () => {
    const first = await s.startWorkout(profileId, pushId, { startedAt: 1000 }, db)
    const [bench] = await setsOf(first)
    await s.updateSet(bench.sets[0].id, { weight: 22.5, reps: 10, completed: true }, db)
    await s.updateSet(bench.sets[1].id, { weight: 42.5, reps: 8, completed: true, type: 'drop' }, db)
    expect(await s.incompleteSetCount(first, db)).toBeGreaterThan(0)
    await s.finishWorkout(first, 2000, db)
    const done = await setsOf(first)
    expect(done).toHaveLength(1)
    expect(done[0].sets.map((x) => x.weight)).toEqual([22.5, 42.5])

    const second = await s.startWorkout(profileId, pushId, { startedAt: 5000 }, db)
    const [bench2] = await setsOf(second)
    expect(bench2.sets.map((x) => [x.weight, x.reps, x.type, x.completed])).toEqual([
      [22.5, 10, 'normal', false], [42.5, 8, 'drop', false],
    ])
  })

  it('backfilled sessions only pre-fill from earlier workouts', async () => {
    const later = await s.startWorkout(profileId, pushId, { startedAt: 10_000 }, db)
    const [bench] = await setsOf(later)
    await s.updateSet(bench.sets[0].id, { weight: 200, reps: 5, completed: true }, db)
    await s.finishWorkout(later, 11_000, db)
    const backfill = await s.startWorkout(profileId, pushId, { startedAt: 1000 }, db)
    const [b] = await setsOf(backfill)
    expect(b.sets[0].weight).toBeNull()
  })

  it('adds and removes sets keeping indexes compact', async () => {
    const id = await s.startWorkout(profileId, pushId, {}, db)
    const [bench] = await setsOf(id)
    await s.updateSet(bench.sets[2].id, { weight: 100, reps: 5 }, db)
    await s.addSet(bench.we.id, 'lb', db)
    await s.removeSet(bench.sets[0].id, db)
    const [after] = await setsOf(id)
    expect(after.sets.map((x) => x.set_index)).toEqual([0, 1, 2])
    expect(after.sets.at(-1)).toMatchObject({ weight: 100, reps: 5 })
  })

  it('adds an ad-hoc exercise and deletes whole workouts', async () => {
    const id = await s.startWorkout(profileId, null, {}, db)
    const curl = (await db.exercises.where('name_key').equals('hammer curl (cable)').first())!
    await s.addExerciseToWorkout(id, curl.id, db)
    expect((await setsOf(id))[0].sets).toHaveLength(3)
    await s.deleteWorkout(id, db)
    expect(await db.workouts.count()).toBe(0)
    expect(await db.sets.count()).toBe(0)
  })
})
