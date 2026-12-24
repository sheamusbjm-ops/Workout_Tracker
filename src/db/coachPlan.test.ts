import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { exportBackup, restoreBackup } from './backup'
import { acceptChange, acceptProposal, getChanges, latestPlan, lightWeeks, saveProposal, undoChange } from './coach'
import { loadSnapshot } from './coachData'
import { planReasons } from './coachPlan'
import { WorkoutDB } from './db'
import { ensureSeeded } from './seed'
import { setSetting } from './settings'
import { finishWorkout, planSession, startWorkout } from './session'
import type { PlanChange } from './types'
import { buildPlan, planProposal, type PlanOptions } from '../logic/coachPlan'

const DAY = 86_400_000
const T0 = new Date(2026, 11, 1, 18).getTime()
let db: WorkoutDB, me: number, dayId: number, rowId: number, bench: number

async function train(at: number, weight: number, reps: number) {
  const id = await startWorkout(me, dayId, { startedAt: at }, db)
  const wes = await db.workout_exercises.where('workout_id').equals(id).primaryKeys()
  await db.sets.where('workout_exercise_id').anyOf(wes).modify((s) => { s.weight = weight; s.reps = reps; s.completed = true })
  await finishWorkout(id, at + 3600_000, db)
}
const filled = async (at: number) => (await planSession(me, dayId, at, 'lb', db)).plan[0].sets.map((s) => `${s.weight}x${s.reps}`)
async function start(at: number, o: PlanOptions = {}) {
  const { snapshot } = (await loadSnapshot(at, db))!
  expect(await acceptProposal(me, planProposal(buildPlan(snapshot, o)!, snapshot), at, db)).toBe('applied')
  return latestPlan(await getChanges(me, db))!
}
const row = () => db.split_day_exercises.get(rowId)

beforeEach(async () => {
  db = new WorkoutDB(`plan-${Math.random()}`)
  await ensureSeeded(db)
  me = (await db.profiles.toCollection().first())!.id
  dayId = (await db.split_days.orderBy('id').first())!.id
  const r = (await db.split_day_exercises.where('split_day_id').equals(dayId).sortBy('position'))[0]
  rowId = r.id; bench = r.exercise_id
  for (const d of [0, 3, 6]) await train(T0 + d * DAY, 100, 10)
})
afterEach(async () => { await db.delete() })

describe('a running plan', () => {
  it('fills in the next workout only after it is accepted, and says why', async () => {
    const at = T0 + 8 * DAY
    expect((await filled(at))[0]).toBe('100x10')
    await start(at)
    expect(await filled(at + DAY)).toEqual(['105x6', '105x6', '105x6'])
    expect((await planReasons(me, dayId, at + DAY, db))?.lifts.get(bench)).toMatch(/All 3 sets reached 10 reps at 100 lb/)
    await undoChange((await getChanges(me, db))[0].id, at + DAY, db)
    expect((await filled(at + 2 * DAY))[0]).toBe('100x10')
    expect(await planReasons(me, dayId, at + 2 * DAY, db)).toBeNull()
  })
  it('waits while Coach SHEA is turned off, and picks up again', async () => {
    const at = T0 + 8 * DAY
    const p = await start(at, { weeks: 6 })
    await setSetting('showCoach', false, db)
    expect((await filled(at + DAY))[0]).toBe('100x10')
    expect(await planReasons(me, dayId, at + DAY, db)).toBeNull()
    expect(await filled(p.from + 22 * DAY)).toHaveLength(3)
    await setSetting('showCoach', true, db)
    expect((await filled(at + DAY))[0]).toBe('105x6')
  })
  it('goes lighter in its light week and comes back to the normal weight', async () => {
    const p = await start(T0 + 8 * DAY, { weeks: 6 })
    expect(p.light).toEqual([4])
    const light = p.from + 22 * DAY
    await train(light - 3 * DAY, 200, 8)
    expect(await filled(light)).toEqual(['180x8', '180x8'])
    await train(light, 180, 8)
    expect(await filled(light + 7 * DAY)).toEqual(['200x9', '200x8', '200x8'])
  })
  it('changes rep ranges for strength and puts them back', async () => {
    const before = await row()
    await start(T0 + 8 * DAY, { goal: 'strength' })
    expect(await row()).toMatchObject({ rep_min: 4, rep_max: 6 })
    // a second plan replaces the first and still knows the original range
    const second = await start(T0 + 9 * DAY, { goal: 'strength', weeks: 4 })
    expect(second.ranges[0].from).toEqual([before!.rep_min, before!.rep_max])
    expect((await getChanges(me, db)).filter((c) => c.status === 'accepted')).toHaveLength(1)
    await start(T0 + 10 * DAY, { goal: 'muscle' })
    expect(await row()).toEqual(before)
  })
  it('leaves a range the person has edited since', async () => {
    const p = await start(T0 + 8 * DAY, { goal: 'strength' })
    await db.split_day_exercises.update(rowId, { rep_min: 3, rep_max: 5 })
    await undoChange(p.id, T0 + 9 * DAY, db)
    expect(await row()).toMatchObject({ rep_min: 3, rep_max: 5 })
  })
  it('moves a light week, and back', async () => {
    const p = await start(T0 + 8 * DAY)
    const id = await saveProposal(me, { key: 'k', title: 't', reason: 'r', change: { kind: 'plan-edit', planId: p.id, light: { from: p.light, to: [2] } } }, 'chat', null, db)
    await acceptChange(id, T0 + 9 * DAY, db)
    expect((await lightWeeks(me, db))[0].from).toBe(p.from + 7 * DAY)
    await undoChange(id, T0 + 9 * DAY, db)
    expect(latestPlan(await getChanges(me, db))!.light).toEqual(p.light)
  })
  it('keeps past light weeks when stopped, and drops the ones to come', async () => {
    const p = await start(T0 + 8 * DAY, { weeks: 12 })
    await undoChange(p.id, p.from + 30 * DAY, db)
    expect(await lightWeeks(me, db)).toHaveLength(1)
  })
  it('does nothing if a lift it changes was swapped out', async () => {
    const { snapshot } = (await loadSnapshot(T0 + 8 * DAY, db))!
    const proposal = planProposal(buildPlan(snapshot, { goal: 'strength' })!, snapshot)
    await db.split_day_exercises.update(rowId, { exercise_id: bench + 1 })
    expect(await acceptProposal(me, proposal, T0 + 8 * DAY, db)).toBe('outdated')
    expect(await getChanges(me, db)).toEqual([])
  })
  it('survives a backup and restore', async () => {
    const p = await start(T0 + 8 * DAY)
    const file = JSON.parse(JSON.stringify(await exportBackup(db)))
    await db.coach_changes.clear()
    await restoreBackup(file, db)
    expect(latestPlan(await getChanges(me, db))).toEqual(p)
    expect(((await getChanges(me, db))[0].change as PlanChange).kind).toBe('plan')
  })
})
