import { afterEach, beforeEach, expect, test } from 'vitest'
import { WorkoutDB } from './db'
import { readMany } from './readMany'

let db: WorkoutDB
beforeEach(async () => {
  db = new WorkoutDB('read-many')
  // 60 exercises done, three sets each, plus a stray far away
  await db.sets.bulkAdd([...Array(60).keys(), 5000].flatMap((we) => [0, 1, 2].map((set_index) => ({
    workout_exercise_id: we + 1, set_index, weight: 100, unit: 'lb' as const, reps: 8, type: 'normal' as const,
    completed: true, rpe: null, distance: null, duration_seconds: null,
  }))))
})
afterEach(() => db.delete())

const plain = (ids: number[]) => db.sets.where('workout_exercise_id').anyOf(ids).toArray()

test.each([
  ['none', []],
  ['a few', [3, 1, 2]],
  ['many together, with gaps', [...Array(60).keys()].map((i) => i + 1).filter((i) => i % 3 !== 0)],
  ['many, out of order and twice', [...Array(40).keys()].map((i) => 40 - i).concat(7, 8)],
  ['many, one far away', [...Array(30).keys()].map((i) => i + 1).concat(5001)],
])('reads the same rows in the same order: %s', async (_name, ids) => {
  expect(await readMany(db.sets, 'workout_exercise_id', ids)).toEqual(await plain(ids))
})
