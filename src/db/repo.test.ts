import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WorkoutDB } from './db'
import { ensureSeeded } from './seed'
import * as repo from './repo'

let db: WorkoutDB
beforeEach(async () => { db = new WorkoutDB(`t-${Math.random()}`); await ensureSeeded(db) })
afterEach(async () => { await db.delete() })

describe('seed', () => {
  it('seeds ~150 exercises and a plan for each PPL/UL day', async () => {
    expect(await db.exercises.count()).toBeGreaterThanOrEqual(150)
    const days = await db.split_days.toArray()
    for (const d of days) {
      expect(await db.split_day_exercises.where('split_day_id').equals(d.id).count()).toBeGreaterThan(4)
    }
    await ensureSeeded(db)
    expect(await db.splits.count()).toBe(1)
  })
  it('flags lower-body and assisted lifts', async () => {
    const squat = await db.exercises.where('name_key').equals('squat (barbell)').first()
    const assisted = await db.exercises.where('name_key').equals('pull up (assisted)').first()
    expect(squat?.is_lower).toBe(true)
    expect(assisted?.is_assisted).toBe(true)
    expect(assisted?.is_lower).toBe(false)
  })
})

describe('exercises', () => {
  const input: repo.ExerciseInput = {
    name: 'Kelso Shrug (Machine)', primary_muscle: 'upper_back', secondary_muscles: ['traps'],
    equipment: 'machine', is_assisted: false, rest_seconds: 90,
  }
  it('creates custom exercises and rejects case-insensitive duplicates', async () => {
    const id = await repo.createExercise(input, db)
    expect((await db.exercises.get(id))?.is_custom).toBe(true)
    await expect(repo.createExercise({ ...input, name: ' kelso shrug (machine) ' }, db))
      .rejects.toBeInstanceOf(repo.DuplicateNameError)
  })
  it('refuses to delete exercises with history', async () => {
    const id = await repo.createExercise(input, db)
    await db.workout_exercises.add({ workout_id: 1, exercise_id: id, position: 0, notes: '', variant: null, superset_id: null })
    expect(await repo.deleteExercise(id, db)).toBe(false)
  })
})

describe('splits', () => {
  it('creates, edits and reorders days', async () => {
    const splitId = await repo.createSplit('Full body', ['A', 'B'], db)
    const c = await repo.addSplitDay(splitId, 'C', db)
    let days = await db.split_days.where('split_id').equals(splitId).sortBy('position')
    expect(days.map((d) => d.label)).toEqual(['A', 'B', 'C'])
    await repo.saveDayOrder([c, days[0].id, days[1].id], db)
    days = await db.split_days.where('split_id').equals(splitId).sortBy('position')
    expect(days.map((d) => d.label)).toEqual(['C', 'A', 'B'])
    await repo.deleteSplitDay(days[0].id, db)
    days = await db.split_days.where('split_id').equals(splitId).sortBy('position')
    expect(days.map((d) => [d.label, d.position])).toEqual([['A', 0], ['B', 1]])
  })
  it('will not delete the active split', async () => {
    const profile = (await db.profiles.toCollection().first())!
    expect(await repo.deleteSplit(profile.split_id!, db)).toBe(false)
    const other = await repo.createSplit('Other', ['X'], db)
    expect(await repo.deleteSplit(other, db)).toBe(true)
  })
  it('adds, edits and removes day exercises keeping positions compact', async () => {
    const day = (await db.split_days.toCollection().first())!
    const before = await db.split_day_exercises.where('split_day_id').equals(day.id).sortBy('position')
    await repo.removeDayExercise(before[0].id, db)
    const after = await db.split_day_exercises.where('split_day_id').equals(day.id).sortBy('position')
    expect(after.map((r) => r.position)).toEqual(after.map((_, i) => i))
    const id = await repo.addDayExercise(day.id, before[0].exercise_id, db)
    await repo.updateDayExercise(id, { rep_min: 5, rep_max: 8 }, db)
    expect(await db.split_day_exercises.get(id)).toMatchObject({ position: after.length, rep_min: 5, rep_max: 8 })
  })
})
