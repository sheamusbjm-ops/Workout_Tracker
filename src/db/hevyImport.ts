// Turns a parsed Hevy export into database rows. Re-importing skips workouts that already exist.
import { db as defaultDb, nameKey, type WorkoutDB } from './db'
import type { Equipment, Exercise } from './types'
import type { HevyParseResult, HevyWorkout } from '../logic/import/hevy'
import { classifyWorkout, type Classification } from '../logic/import/classify'

export const UNMAPPED = ''

export interface PlannedWorkout {
  workout: HevyWorkout
  exists: boolean
  classification: Classification
}

export interface ImportPlan {
  workouts: PlannedWorkout[]
  /** exercise titles with no match in the library (by case-insensitive name) */
  unmatched: string[]
  setCount: number
}

export function guessEquipment(name: string): Equipment {
  const n = name.toLowerCase()
  if (n.includes('smith')) return 'smith'
  if (n.includes('cable')) return 'cable'
  if (n.includes('dumbbell')) return 'dumbbell'
  if (n.includes('barbell')) return 'barbell'
  if (n.includes('machine')) return 'machine'
  if (n.includes('kettlebell')) return 'kettlebell'
  if (n.includes('band')) return 'band'
  return 'other'
}

export async function planImport(parsed: HevyParseResult, db: WorkoutDB = defaultDb): Promise<ImportPlan> {
  const exercises = await db.exercises.toArray()
  const byKey = new Map(exercises.map((e) => [e.name_key, e]))
  const existingKeys = new Set(
    (await db.workouts.where('source_key').anyOf(parsed.workouts.map((w) => w.key)).toArray()).map((w) => w.source_key),
  )
  const unmatched = new Set<string>()
  const workouts = parsed.workouts.map((w) => {
    const cls = classifyWorkout(w.title, w.exercises.map((e) => {
      const ex = byKey.get(nameKey(e.title))
      if (!ex) unmatched.add(e.title)
      return { primary: ex?.primary_muscle || null, secondary: ex?.secondary_muscles ?? [], sets: e.sets }
    }))
    return { workout: w, exists: existingKeys.has(w.key), classification: cls }
  })
  // keep the first-seen display spelling per normalized name
  const seen = new Set<string>()
  const unique = [...unmatched].filter((t) => !seen.has(nameKey(t)) && seen.add(nameKey(t)))
  return { workouts, unmatched: unique.sort((a, b) => a.localeCompare(b)), setCount: parsed.workouts.reduce((n, w) => n + w.exercises.reduce((m, e) => m + e.sets.length, 0), 0) }
}

export interface ImportResult {
  added: number
  skipped: number
  sets: number
  newExercises: number
}

/**
 * Write the planned workouts. `dayFor` maps a workout key to a split day label (or null for none).
 * Unknown exercises become custom exercises with no muscles yet (shown on the Unmapped screen).
 */
export async function commitImport(
  plan: ImportPlan, profileId: number, dayFor: (key: string) => string | null, db: WorkoutDB = defaultDb,
): Promise<ImportResult> {
  return db.transaction('rw', [db.profiles, db.exercises, db.split_days, db.workouts, db.workout_exercises, db.sets], async () => {
    const profile = await db.profiles.get(profileId)
    const days = profile?.split_id ? await db.split_days.where('split_id').equals(profile.split_id).toArray() : []
    const dayId = new Map(days.map((d) => [d.label.trim().toLowerCase(), d.id]))
    const exByKey = new Map((await db.exercises.toArray()).map((e) => [e.name_key, e.id]))
    let newExercises = 0, added = 0, skipped = 0, sets = 0

    async function exerciseId(title: string): Promise<number> {
      const key = nameKey(title)
      const found = exByKey.get(key)
      if (found !== undefined) return found
      const ex: Omit<Exercise, 'id'> = {
        name: title.trim(), name_key: key, primary_muscle: UNMAPPED, secondary_muscles: [],
        equipment: guessEquipment(title), is_custom: true, is_assisted: /assist/i.test(title), is_lower: false, rest_seconds: null,
      }
      const id = await db.exercises.add(ex)
      exByKey.set(key, id); newExercises++
      return id
    }

    for (const { workout: w } of plan.workouts) {
      if (await db.workouts.where('source_key').equals(w.key).count()) { skipped++; continue }
      const label = dayFor(w.key)
      const workoutId = await db.workouts.add({
        profile_id: profileId, split_day_id: label ? dayId.get(label.toLowerCase()) ?? null : null,
        started_at: w.start, ended_at: w.end ?? w.start, notes: w.description, title: w.title, source_key: w.key,
      })
      for (const [position, e] of w.exercises.entries()) {
        const weId = await db.workout_exercises.add({
          workout_id: workoutId, exercise_id: await exerciseId(e.title), position, notes: e.notes, variant: null,
          superset_id: e.sets.find((s) => s.superset_id !== null)?.superset_id ?? null,
        })
        await db.sets.bulkAdd(e.sets.map((s, i) => ({
          workout_exercise_id: weId, set_index: i, weight: s.weight, unit: 'lb' as const, reps: s.reps, type: s.type,
          completed: true, rpe: s.rpe, distance: s.distance_miles, duration_seconds: s.duration_seconds,
        })))
        sets += e.sets.length
      }
      added++
    }
    return { added, skipped, sets, newExercises }
  })
}

/** Combine `dropId` into `keepId`: all history and plan rows move over, then `dropId` is deleted. */
export async function mergeExercises(keepId: number, dropId: number, db: WorkoutDB = defaultDb) {
  if (keepId === dropId) return
  await db.transaction('rw', db.exercises, db.workout_exercises, db.split_day_exercises, async () => {
    await db.workout_exercises.where('exercise_id').equals(dropId).modify({ exercise_id: keepId })
    await db.split_day_exercises.where('exercise_id').equals(dropId).modify({ exercise_id: keepId })
    await db.exercises.delete(dropId)
  })
}
