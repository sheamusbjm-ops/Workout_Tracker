import { expect, it } from 'vitest'
import { currentExercise, currentSet, openExerciseAfter, openSetAfter } from './workoutFocus'

const sets = (...done: boolean[]) => done.map((completed, i) => ({ id: i + 1, completed }))

it('starts on the first set that isn’t saved', () => {
  expect(currentSet(sets(true, false, false), null)?.id).toBe(2)
  expect(currentSet(sets(true, true), null)?.id).toBe(2)
  expect(currentSet(sets(true, false), 1)?.id).toBe(1)
  expect(currentSet([], null)).toBeUndefined()
  expect(currentSet(sets(false), 99)?.id).toBe(1) // the picked set was removed
})
it('moves on to the next unsaved set, then back to skipped ones', () => {
  expect(openSetAfter(sets(false, true, false), 2)?.id).toBe(3)
  expect(openSetAfter(sets(false, true, true), 3)?.id).toBe(1)
  expect(openSetAfter(sets(true, false), 2)).toBeUndefined()
})
it('finds the exercise to do, and the next one with sets left', () => {
  const items = [{ id: 10, sets: sets(true) }, { id: 20, sets: sets(false) }, { id: 30, sets: sets(false) }]
  expect(currentExercise(items, null)?.id).toBe(20)
  expect(currentExercise(items, 10)?.id).toBe(10)
  expect(openExerciseAfter(items, 30)?.id).toBe(20)
  expect(openExerciseAfter([items[0]], 10)).toBeUndefined()
})
