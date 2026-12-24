import { expect, it } from 'vitest'
import { currentExercise, currentSet, openExerciseAfter, openSetAfter, setStatus } from './workoutFocus'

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
it('tells saved, planned and forgotten sets apart', () => {
  const all = (s: ReturnType<typeof sets>, current?: number, over?: boolean) => s.map((x) => setStatus(s, x.id, current, over))
  expect(all(sets(true, false, false), 2)).toEqual(['Saved', 'Planned', 'Planned'])
  expect(all(sets(true, false, false), 3)).toEqual(['Saved', 'Not saved', 'Planned']) // moved on without saving
  expect(all(sets(false, true, false), 3)).toEqual(['Not saved', 'Saved', 'Planned']) // a later set is saved
  expect(all(sets(false, true, false), 1)).toEqual(['Not saved', 'Saved', 'Planned'])
  expect(all(sets(true, false), 1, true)).toEqual(['Saved', 'Not saved']) // editing a finished workout
})
it('finds the exercise to do, and the next one with sets left', () => {
  const items = [{ id: 10, sets: sets(true) }, { id: 20, sets: sets(false) }, { id: 30, sets: sets(false) }]
  expect(currentExercise(items, null)?.id).toBe(20)
  expect(currentExercise(items, 10)?.id).toBe(10)
  expect(openExerciseAfter(items, 30)?.id).toBe(20)
  expect(openExerciseAfter([items[0]], 10)).toBeUndefined()
})
