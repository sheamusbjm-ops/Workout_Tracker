// Read-side queries that feed the pure stats functions.
import { db as defaultDb, type WorkoutDB } from './db'
import { readMany } from './readMany'
import type { Exercise } from './types'
import { groupBy } from '../logic/groupBy'
import type { ProgressSession } from '../logic/progress'
import type { VolumeSet } from '../logic/volume'
import type { MuscleSet } from '../logic/muscleStats'

async function finishedWorkouts(profileId: number, db: WorkoutDB, since = -Infinity) {
  const ws = await db.workouts.where('[profile_id+started_at]').between([profileId, since], [profileId, Infinity]).toArray()
  return new Map(ws.filter((w) => w.ended_at !== null).map((w) => [w.id, w]))
}

/** Every finished session of one exercise, with its sets. */
export async function exerciseSessions(exerciseId: number, profileId: number, db: WorkoutDB = defaultDb): Promise<ProgressSession[]> {
  const workouts = await finishedWorkouts(profileId, db)
  const wes = (await db.workout_exercises.where('exercise_id').equals(exerciseId).toArray()).filter((we) => workouts.has(we.workout_id))
  return Promise.all(wes.map(async (we) => ({
    workoutId: we.workout_id,
    date: workouts.get(we.workout_id)!.started_at,
    variant: we.variant,
    sets: await db.sets.where('workout_exercise_id').equals(we.id).sortBy('set_index'),
  })))
}

/** Exercises the profile has logged, most recently done first. */
export async function loggedExercises(profileId: number, db: WorkoutDB = defaultDb) {
  const workouts = await finishedWorkouts(profileId, db)
  const wes = await readMany(db.workout_exercises, 'workout_id', [...workouts.keys()])
  const last = new Map<number, { date: number; count: number }>()
  for (const we of wes) {
    const date = workouts.get(we.workout_id)!.started_at
    const cur = last.get(we.exercise_id)
    last.set(we.exercise_id, { date: Math.max(cur?.date ?? 0, date), count: (cur?.count ?? 0) + 1 })
  }
  const exercises = await db.exercises.bulkGet([...last.keys()])
  return exercises
    .filter((e) => e !== undefined)
    .map((e) => ({ exercise: e!, ...last.get(e!.id)! }))
    .sort((a, b) => b.date - a.date)
}

/** Every lift done since `since`, with its sessions oldest first. Reads that stretch only, not the whole log. */
export async function liftsSince(profileId: number, since: number, db: WorkoutDB = defaultDb): Promise<{ exercise: Exercise; sessions: ProgressSession[] }[]> {
  const workouts = await finishedWorkouts(profileId, db, since)
  const wes = await readMany(db.workout_exercises, 'workout_id', [...workouts.keys()])
  const sets = groupBy(await readMany(db.sets, 'workout_exercise_id', wes.map((w) => w.id)), (s) => s.workout_exercise_id)
  const byExercise = groupBy(wes, (w) => w.exercise_id)
  const exercises = await db.exercises.bulkGet([...byExercise.keys()])
  return exercises.filter((e) => e !== undefined).map((exercise) => ({
    exercise,
    sessions: byExercise.get(exercise.id)!.map((we) => ({
      workoutId: we.workout_id, date: workouts.get(we.workout_id)!.started_at, variant: we.variant,
      sets: (sets.get(we.id) ?? []).sort((a, b) => a.set_index - b.set_index),
    })).sort((a, b) => a.date - b.date),
  }))
}

/** All sets since `since`, tagged with their exercise's muscles, for weekly volume. */
export async function volumeSets(profileId: number, since: number, db: WorkoutDB = defaultDb): Promise<(VolumeSet & MuscleSet)[]> {
  const workouts = await finishedWorkouts(profileId, db, since)
  const wes = await readMany(db.workout_exercises, 'workout_id', [...workouts.keys()])
  const exercises = new Map((await db.exercises.bulkGet([...new Set(wes.map((w) => w.exercise_id))])).filter(Boolean).map((e) => [e!.id, e!]))
  const sets = await readMany(db.sets, 'workout_exercise_id', wes.map((w) => w.id))
  const weById = new Map(wes.map((w) => [w.id, w]))
  return sets.flatMap((s) => {
    const we = weById.get(s.workout_exercise_id)!
    const ex = exercises.get(we.exercise_id)
    if (!ex) return []
    return [{
      ...s, date: workouts.get(we.workout_id)!.started_at, primary: ex.primary_muscle, secondary: ex.secondary_muscles,
      workoutId: we.workout_id, exerciseId: ex.id, exerciseName: ex.name,
    }]
  })
}
