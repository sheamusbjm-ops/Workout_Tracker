// Read side of the Train screen and the workout recap.
import { compareResults, resultOf, type Comparison, type Result } from '../logic/compare'
import { db as defaultDb, type WorkoutDB } from './db'
import { lastPerformance, planSession } from './session'
import type { Exercise, Unit, WorkoutSet } from './types'

export interface PreviewRow {
  exercise: Exercise
  /** sets the workout will start with */
  sets: number
  repMin: number
  repMax: number
  /** best set (or total time) of the session it is pre-filled from; null = never logged */
  previous: Result | null
}

export interface SessionPreview {
  rows: PreviewRow[]
  sets: number
  /** how long this day took last time; null when unknown */
  lastMinutes: number | null
}

/** Longer than this and the workout was almost certainly left open by accident. */
const MAX_MINUTES = 5 * 60

/** What pressing Start on this split day would bring up. Changes nothing. */
export async function sessionPreview(profileId: number, dayId: number, unit: Unit, now: number, db: WorkoutDB = defaultDb): Promise<SessionPreview> {
  const { rows, last, plan } = await planSession(profileId, dayId, now, unit, db)
  const exercises = await db.exercises.bulkGet(rows.map((r) => r.exercise_id))
  const out = rows.flatMap((r, i): PreviewRow[] => {
    const exercise = exercises[i]
    if (!exercise) return []
    return [{
      exercise, sets: plan[i].sets.length, repMin: r.rep_min, repMax: r.rep_max,
      previous: resultOf(last.get(r.exercise_id)?.sets ?? [], exercise),
    }]
  })
  const before = await db.workouts.where('[profile_id+started_at]').between([profileId, -Infinity], [profileId, now])
    .reverse().filter((w) => w.split_day_id === dayId && w.ended_at !== null).first()
  const minutes = before ? Math.round((before.ended_at! - before.started_at) / 60_000) : 0
  return { rows: out, sets: out.reduce((n, r) => n + r.sets, 0), lastMinutes: minutes > 0 && minutes <= MAX_MINUTES ? minutes : null }
}

export interface RecapRow {
  weId: number
  exercise: Exercise | undefined
  variant: string | null
  sets: WorkoutSet[]
  previous: Result | null
  current: Result | null
  change: Comparison
}

/** Each exercise of a saved workout next to the session it was pre-filled from. */
export async function workoutRecap(workoutId: number, db: WorkoutDB = defaultDb): Promise<RecapRow[]> {
  const w = await db.workouts.get(workoutId)
  if (!w) return []
  const wes = await db.workout_exercises.where('workout_id').equals(workoutId).sortBy('position')
  const exercises = await db.exercises.bulkGet(wes.map((x) => x.exercise_id))
  return Promise.all(wes.map(async (we, i) => {
    const exercise = exercises[i]
    const sets = await db.sets.where('workout_exercise_id').equals(we.id).sortBy('set_index')
    const past = await lastPerformance(w.profile_id, we.exercise_id, w.started_at, w.split_day_id, db)
    const previous = resultOf(past?.sets ?? [], exercise)
    const current = resultOf(sets, exercise)
    return { weId: we.id, exercise, variant: we.variant, sets, previous, current, change: compareResults(previous, current, past?.variant, we.variant, past !== null) }
  }))
}
