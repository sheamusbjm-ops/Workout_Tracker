import { nameKey, type WorkoutDB } from './db'
import { EXERCISE_LIBRARY, PPL_UL_PLAN } from './exerciseLibrary'
import { LOWER_BODY } from './muscles'
import { DEFAULT_NAME, EMPTY_DETAILS } from './profileDefaults'
import type { Exercise } from './types'

export const DEFAULT_SPLIT_NAME = 'PPL / UL'
export const PPL_UL_DAYS = ['Push', 'Pull', 'Legs', 'Upper', 'Lower'] as const

export function libraryToExercises(): Omit<Exercise, 'id'>[] {
  return EXERCISE_LIBRARY.map((e) => ({
    ...e,
    name_key: nameKey(e.name),
    is_custom: false,
    is_lower: LOWER_BODY.has(e.primary_muscle),
    rest_seconds: null,
  }))
}

/**
 * First-run setup: exercise library, PPL/UL split with a starting plan, and a default profile.
 * Each step only runs if its table is empty, so this is safe to call on every launch.
 */
export async function ensureSeeded(db: WorkoutDB): Promise<void> {
  await db.transaction(
    'rw',
    [db.profiles, db.exercises, db.splits, db.split_days, db.split_day_exercises],
    async () => {
      // Add any library exercises this device doesn't have yet (new installs and library updates).
      const have = new Set(await db.exercises.orderBy('name_key').keys())
      const missing = libraryToExercises().filter((e) => !have.has(e.name_key))
      if (missing.length > 0) await db.exercises.bulkAdd(missing)
      let splitId = (await db.splits.toCollection().first())?.id
      if (splitId === undefined) {
        splitId = await db.splits.add({ name: DEFAULT_SPLIT_NAME })
        for (const [position, label] of PPL_UL_DAYS.entries()) {
          const dayId = await db.split_days.add({ split_id: splitId, position, label })
          for (const [i, [name, sets, min, max]] of PPL_UL_PLAN[label].entries()) {
            const ex = await db.exercises.where('name_key').equals(nameKey(name)).first()
            if (!ex) continue
            await db.split_day_exercises.add({
              split_day_id: dayId, exercise_id: ex.id, position: i,
              target_sets: sets, rep_min: min, rep_max: max,
            })
          }
        }
      }
      if ((await db.profiles.count()) === 0) {
        await db.profiles.add({ ...EMPTY_DETAILS, name: DEFAULT_NAME, unit: 'lb', split_id: splitId })
      }
    },
  )
}
