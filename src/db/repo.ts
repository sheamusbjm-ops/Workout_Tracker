// Database operations used by the UI. Each multi-table change runs in one transaction.
import { db as defaultDb, nameKey, type WorkoutDB } from './db'
import { LOWER_BODY } from './muscles'
import type { Exercise, Profile, SplitDayExercise } from './types'
import { renumber } from '../logic/order'

export type ExerciseInput = Pick<
  Exercise, 'name' | 'primary_muscle' | 'secondary_muscles' | 'equipment' | 'is_assisted' | 'rest_seconds'
> & Pick<Partial<Exercise>, 'cardio'>

export class DuplicateNameError extends Error {}

async function assertNameFree(db: WorkoutDB, name: string, exceptId?: number) {
  const existing = await db.exercises.where('name_key').equals(nameKey(name)).first()
  if (existing && existing.id !== exceptId) throw new DuplicateNameError(`"${existing.name}" already exists`)
}

export async function createExercise(input: ExerciseInput, db: WorkoutDB = defaultDb): Promise<number> {
  const name = input.name.trim()
  if (!name) throw new Error('Name is required')
  return db.transaction('rw', db.exercises, async () => {
    await assertNameFree(db, name)
    return db.exercises.add({
      ...input, name, name_key: nameKey(name), is_custom: true,
      is_lower: LOWER_BODY.has(input.primary_muscle),
    })
  })
}

export async function updateExercise(id: number, input: ExerciseInput, db: WorkoutDB = defaultDb) {
  const name = input.name.trim()
  if (!name) throw new Error('Name is required')
  await db.transaction('rw', db.exercises, async () => {
    await assertNameFree(db, name, id)
    await db.exercises.update(id, {
      ...input, name, name_key: nameKey(name), is_lower: LOWER_BODY.has(input.primary_muscle),
    })
  })
}

/** Exercises with logged history can't be deleted (merge them instead, milestone 7). */
export async function deleteExercise(id: number, db: WorkoutDB = defaultDb): Promise<boolean> {
  return db.transaction('rw', db.exercises, db.workout_exercises, db.split_day_exercises, async () => {
    if ((await db.workout_exercises.where('exercise_id').equals(id).count()) > 0) return false
    await db.split_day_exercises.where('exercise_id').equals(id).delete()
    await db.exercises.delete(id)
    return true
  })
}

// ---- Splits ----

export async function createSplit(name: string, dayLabels: string[], db: WorkoutDB = defaultDb) {
  return db.transaction('rw', db.splits, db.split_days, async () => {
    const splitId = await db.splits.add({ name: name.trim() || 'New split' })
    await db.split_days.bulkAdd(dayLabels.map((label, position) => ({ split_id: splitId, position, label })))
    return splitId
  })
}

export async function renameSplit(id: number, name: string, db: WorkoutDB = defaultDb) {
  await db.splits.update(id, { name: name.trim() || 'Untitled split' })
}

/** Deletes a split that no profile uses. Past workouts keep their data but lose the day link. */
export async function deleteSplit(id: number, db: WorkoutDB = defaultDb): Promise<boolean> {
  return db.transaction(
    'rw', [db.profiles, db.splits, db.split_days, db.split_day_exercises, db.workouts],
    async () => {
      if ((await db.profiles.filter((p) => p.split_id === id).count()) > 0) return false
      const dayIds = await db.split_days.where('split_id').equals(id).primaryKeys()
      await db.split_day_exercises.where('split_day_id').anyOf(dayIds).delete()
      await db.workouts.where('split_day_id').anyOf(dayIds).modify({ split_day_id: null })
      await db.split_days.bulkDelete(dayIds)
      await db.splits.delete(id)
      return true
    },
  )
}

export async function setActiveSplit(profileId: number, splitId: number, db: WorkoutDB = defaultDb) {
  await db.profiles.update(profileId, { split_id: splitId })
}

export async function addSplitDay(splitId: number, label: string, db: WorkoutDB = defaultDb) {
  return db.transaction('rw', db.split_days, async () => {
    const count = await db.split_days.where('split_id').equals(splitId).count()
    return db.split_days.add({ split_id: splitId, position: count, label: label.trim() || `Day ${count + 1}` })
  })
}

export async function renameSplitDay(id: number, label: string, db: WorkoutDB = defaultDb) {
  await db.split_days.update(id, { label: label.trim() || 'Day' })
}

export async function deleteSplitDay(id: number, db: WorkoutDB = defaultDb) {
  await db.transaction('rw', db.split_days, db.split_day_exercises, db.workouts, async () => {
    const day = await db.split_days.get(id)
    if (!day) return
    await db.split_day_exercises.where('split_day_id').equals(id).delete()
    await db.workouts.where('split_day_id').equals(id).modify({ split_day_id: null })
    await db.split_days.delete(id)
    const rest = await db.split_days.where('split_id').equals(day.split_id).sortBy('position')
    await db.split_days.bulkPut(renumber(rest))
  })
}

/** Persist a new order for days or day exercises (pass the full list in the desired order). */
export async function saveDayOrder(ids: number[], db: WorkoutDB = defaultDb) {
  await db.transaction('rw', db.split_days, async () => {
    await Promise.all(ids.map((id, position) => db.split_days.update(id, { position })))
  })
}
export async function saveDayExerciseOrder(ids: number[], db: WorkoutDB = defaultDb) {
  await db.transaction('rw', db.split_day_exercises, async () => {
    await Promise.all(ids.map((id, position) => db.split_day_exercises.update(id, { position })))
  })
}

export async function addDayExercise(
  dayId: number, exerciseId: number, db: WorkoutDB = defaultDb,
): Promise<number> {
  return db.transaction('rw', db.split_day_exercises, async () => {
    const count = await db.split_day_exercises.where('split_day_id').equals(dayId).count()
    return db.split_day_exercises.add({
      split_day_id: dayId, exercise_id: exerciseId, position: count,
      target_sets: 2, rep_min: 8, rep_max: 12,
    })
  })
}

export async function updateDayExercise(
  id: number, changes: Partial<Pick<SplitDayExercise, 'target_sets' | 'rep_min' | 'rep_max'>>,
  db: WorkoutDB = defaultDb,
) {
  await db.split_day_exercises.update(id, changes)
}

export async function removeDayExercise(id: number, db: WorkoutDB = defaultDb) {
  await db.transaction('rw', db.split_day_exercises, async () => {
    const row = await db.split_day_exercises.get(id)
    if (!row) return
    await db.split_day_exercises.delete(id)
    const rest = await db.split_day_exercises.where('split_day_id').equals(row.split_day_id).sortBy('position')
    await db.split_day_exercises.bulkPut(renumber(rest))
  })
}

export const SPLIT_TEMPLATES: { name: string; days: string[] }[] = [
  { name: 'Full body (3 days)', days: ['Full Body A', 'Full Body B', 'Full Body C'] },
  { name: 'Upper / Lower', days: ['Upper', 'Lower'] },
  { name: 'Push / Pull / Legs', days: ['Push', 'Pull', 'Legs'] },
  { name: 'Blank', days: ['Day 1'] },
]

// ---- Profiles ----

export async function updateProfile(id: number, changes: Partial<Omit<Profile, 'id'>>, db: WorkoutDB = defaultDb) {
  await db.profiles.update(id, changes)
}

/** Delete a profile with its workouts, check-ins, bodyweight, food log and health data. The last remaining profile can't be deleted. */
export async function deleteProfile(id: number, db: WorkoutDB = defaultDb): Promise<boolean> {
  return db.transaction('rw', [db.profiles, db.workouts, db.workout_exercises, db.sets, db.body_weights, db.workout_reviews, db.food_entries, db.nutrition_targets, db.health_days], async () => {
    if ((await db.profiles.count()) <= 1) return false
    const wIds = await db.workouts.where('profile_id').equals(id).primaryKeys()
    const weIds = await db.workout_exercises.where('workout_id').anyOf(wIds).primaryKeys()
    await db.sets.where('workout_exercise_id').anyOf(weIds).delete()
    await db.workout_exercises.bulkDelete(weIds)
    await db.workouts.bulkDelete(wIds)
    await db.body_weights.where('profile_id').equals(id).delete()
    await db.workout_reviews.where('profile_id').equals(id).delete()
    await db.food_entries.where('profile_id').equals(id).delete()
    await db.nutrition_targets.where('profile_id').equals(id).delete()
    await db.health_days.where('profile_id').equals(id).delete()
    await db.profiles.delete(id)
    return true
  })
}
