import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { acceptChange, getChanges, lightWeeks, saveProposal, skipChange, syncWeekProposals, undoChange } from './coach'
import { loadSnapshot } from './coachData'
import { WorkoutDB } from './db'
import { ensureSeeded } from './seed'
import { finishWorkout, startWorkout } from './session'
import type { ChangeProposal, RoutineChange } from './types'

const DAY = 86_400_000
const T0 = new Date(2026, 11, 14, 18).getTime()
let db: WorkoutDB, profileId: number, dayId: number, rowId: number, bench: number

/** Log the day, filling every working set with the given numbers. */
async function train(at: number, weight?: number, reps?: number) {
  const id = await startWorkout(profileId, dayId, { startedAt: at }, db)
  const wes = await db.workout_exercises.where('workout_id').equals(id).primaryKeys()
  await db.sets.where('workout_exercise_id').anyOf(wes).modify((s) => { if (weight) { s.weight = weight; s.reps = reps! } s.completed = true })
  await finishWorkout(id, at + 3600_000, db)
}
async function filled(at: number) {
  const id = await startWorkout(profileId, dayId, { startedAt: at }, db)
  const we = (await db.workout_exercises.where('workout_id').equals(id).sortBy('position'))[0]
  const sets = await db.sets.where('workout_exercise_id').equals(we.id).sortBy('set_index')
  const wes = await db.workout_exercises.where('workout_id').equals(id).primaryKeys()
  await db.sets.where('workout_exercise_id').anyOf(wes).delete(); await db.workout_exercises.bulkDelete(wes); await db.workouts.delete(id)
  return { exercise: we.exercise_id, sets: sets.map((s) => `${s.weight}x${s.reps}`) }
}
const propose = (change: RoutineChange, key = 'k') => saveProposal(profileId, { key, title: 't', reason: 'r', change }, 'chat', null, db)

beforeEach(async () => {
  db = new WorkoutDB(`coach-${Math.random()}`)
  await ensureSeeded(db)
  profileId = (await db.profiles.toCollection().first())!.id
  dayId = (await db.split_days.orderBy('id').first())!.id
  const row = (await db.split_day_exercises.where('split_day_id').equals(dayId).sortBy('position'))[0]
  rowId = row.id; bench = row.exercise_id
  await train(T0, 100, 8)
})
afterEach(async () => { await db.delete() })

describe('accepted changes reach the next workout', () => {
  it('adds a set, once, and undo takes it back', async () => {
    const id = await propose({ kind: 'sets', rowId, dayId, exerciseId: bench, from: 3, to: 4 })
    expect((await filled(T0 + DAY)).sets).toHaveLength(3) // nothing before accepting
    expect(await acceptChange(id, T0 + DAY, db)).toBe('applied')
    expect((await db.split_day_exercises.get(rowId))?.target_sets).toBe(4)
    expect((await filled(T0 + 2 * DAY)).sets).toHaveLength(4)
    await undoChange(id, T0 + 2 * DAY, db)
    expect((await db.split_day_exercises.get(rowId))?.target_sets).toBe(3)
    expect((await filled(T0 + 3 * DAY)).sets).toHaveLength(3)
  })
  it('fills in a new weight, then lets the log lead', async () => {
    await acceptChange(await propose({ kind: 'load', dayId, exerciseId: bench, from: 100, to: 105, unit: 'lb', reps: 6 }), T0 + DAY, db)
    expect((await filled(T0 + 2 * DAY)).sets).toEqual(['105x6', '105x6', '105x6'])
    await train(T0 + 3 * DAY, 110, 7)
    expect((await filled(T0 + 4 * DAY)).sets[0]).toBe('110x7')
  })
  it('swaps a lift and swaps it back', async () => {
    const other = (await db.exercises.where('name_key').equals('chest press (machine)').first())!.id
    const id = await propose({ kind: 'swap', rowId, dayId, exerciseId: bench, toExerciseId: other })
    await acceptChange(id, T0 + DAY, db)
    expect((await filled(T0 + 2 * DAY)).exercise).toBe(other)
    await undoChange(id, T0 + 2 * DAY, db)
    expect((await filled(T0 + 3 * DAY)).exercise).toBe(bench)
  })
  it('lightens for a week, then returns to the normal numbers', async () => {
    await acceptChange(await propose({ kind: 'light-week', days: 7, from: null, until: null }), T0 + DAY, db)
    expect((await filled(T0 + 2 * DAY)).sets).toEqual(['90x8', '90x8'])
    await train(T0 + 2 * DAY)
    expect((await filled(T0 + 4 * DAY)).sets).toEqual(['90x8', '90x8']) // not lighter still
    expect((await filled(T0 + 9 * DAY)).sets).toEqual(['100x8', '100x8', '100x8'])
    expect((await lightWeeks(profileId, db))[0]).toEqual({ from: T0 + DAY, to: T0 + 8 * DAY })
  })
  it('leaves a routine that has moved on alone', async () => {
    const id = await propose({ kind: 'sets', rowId, dayId, exerciseId: bench, from: 3, to: 4 })
    await db.split_day_exercises.update(rowId, { exercise_id: bench + 1 })
    expect(await acceptChange(id, T0 + DAY, db)).toBe('outdated')
    expect((await db.split_day_exercises.get(rowId))?.target_sets).toBe(3)
  })
})

describe('weekly suggestions', () => {
  const p = (key: string): ChangeProposal => ({ key, title: key, reason: 'r', change: { kind: 'light-week', days: 7, from: null, until: null } })
  it('refresh until the user decides, then stay', async () => {
    await syncWeekProposals(profileId, T0, [p('a'), p('b')], db)
    await syncWeekProposals(profileId, T0, [p('c')], db)
    expect((await getChanges(profileId, db)).map((c) => c.key)).toEqual(['c'])
    await skipChange((await getChanges(profileId, db))[0].id, T0, db)
    await syncWeekProposals(profileId, T0, [p('d')], db)
    expect((await getChanges(profileId, db)).map((c) => [c.key, c.status])).toEqual([['c', 'skipped']])
  })
  it('reads the whole log into a snapshot', async () => {
    const { snapshot } = (await loadSnapshot(T0 + DAY, db))!
    expect(snapshot.workouts).toHaveLength(1)
    expect(snapshot.sessions.get(bench)?.[0].sets).toHaveLength(3)
    expect(snapshot.routine[0].rows[0].exerciseId).toBe(bench)
    expect(snapshot.nextDayId).not.toBe(dayId)
  })
})
