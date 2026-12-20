import { db as defaultDb, type WorkoutDB } from './db'
import type { WorkoutReview } from './types'

export function emptyReview(workoutId: number, profileId: number): WorkoutReview {
  return {
    workout_id: workoutId, profile_id: profileId, created_at: Date.now(),
    effort: null, energy: null, sleep: null, fuel: null, protein: null, crowd: null, pain: null, lift_feel: {}, notes: '',
  }
}

/** Save part of a workout's check-in, creating it if needed. */
export async function saveReview(workoutId: number, profileId: number, changes: Partial<WorkoutReview>, db: WorkoutDB = defaultDb) {
  await db.transaction('rw', db.workout_reviews, async () => {
    const cur = (await db.workout_reviews.get(workoutId)) ?? emptyReview(workoutId, profileId)
    await db.workout_reviews.put({ ...cur, ...changes, workout_id: workoutId, profile_id: profileId })
  })
}

/** A profile's check-ins with their workout start times, newest first. */
export async function recentReviews(profileId: number, limit = 10, db: WorkoutDB = defaultDb) {
  const rs = await db.workout_reviews.where('profile_id').equals(profileId).toArray()
  const ws = await db.workouts.bulkGet(rs.map((r) => r.workout_id))
  return rs.flatMap((r, i) => (ws[i] ? [{ ...r, started_at: ws[i]!.started_at }] : []))
    .sort((a, b) => b.started_at - a.started_at).slice(0, limit)
}
