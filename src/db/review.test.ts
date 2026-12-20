import { afterEach, describe, expect, it } from 'vitest'
import { WorkoutDB } from './db'
import { recentReviews, saveReview } from './review'

let db: WorkoutDB
afterEach(async () => { await db.delete() })

describe('reviews', () => {
  it('upserts answers and lists them newest first', async () => {
    db = new WorkoutDB(`rev-${Math.random()}`)
    const a = await db.workouts.add({ profile_id: 1, split_day_id: null, started_at: 1000, ended_at: 2000, notes: '', title: 'A', source_key: null })
    const b = await db.workouts.add({ profile_id: 1, split_day_id: null, started_at: 5000, ended_at: 6000, notes: '', title: 'B', source_key: null })
    await saveReview(a, 1, { effort: 7 }, db)
    await saveReview(a, 1, { sleep: 'lt5' }, db)
    await saveReview(b, 1, { lift_feel: { 3: 'easy' } }, db)
    const rs = await recentReviews(1, 10, db)
    expect(rs.map((r) => r.workout_id)).toEqual([b, a])
    expect(rs[1]).toMatchObject({ effort: 7, sleep: 'lt5' })
  })
})
