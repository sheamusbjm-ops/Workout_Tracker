import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WorkoutDB } from './db'
import { ensureSeeded } from './seed'
import { BEGINNER_SPLIT_NAME, ensureBeginnerProgram } from './beginner'
import { getActiveProfile, setActiveProfile } from './profile'
import { EMPTY_DETAILS } from './profileDefaults'
import { deleteProfile } from './repo'
import { finishWorkout, startWorkout, updateSet } from './session'
import { progressionHint } from '../logic/progression'

let db: WorkoutDB
const addProfile = (name: string, split_id: number | null) => db.profiles.add({ ...EMPTY_DETAILS, name, unit: 'lb', split_id })
beforeEach(async () => { db = new WorkoutDB(`p-${Math.random()}`); await ensureSeeded(db) })
afterEach(async () => { await db.delete() })

describe('profiles', () => {
  it('switches the active profile and falls back to the first', async () => {
    const me = (await getActiveProfile(db))!
    const alex = await addProfile('Alex', null)
    await setActiveProfile(alex, db)
    expect((await getActiveProfile(db))?.name).toBe('Alex')
    await deleteProfile(alex, db)
    expect((await getActiveProfile(db))?.id).toBe(me.id)
    expect(await deleteProfile(me.id, db)).toBe(false)
  })

  it("pre-fills each profile from their own history only", async () => {
    const me = (await getActiveProfile(db))!
    const alex = await addProfile('Alex', me.split_id)
    const push = (await db.split_days.where({ split_id: me.split_id!, position: 0 }).first())!
    const w = await startWorkout(me.id, push.id, { startedAt: 1000 }, db)
    const we = (await db.workout_exercises.where('workout_id').equals(w).first())!
    const set = (await db.sets.where('workout_exercise_id').equals(we.id).first())!
    await updateSet(set.id, { weight: 225, reps: 5, completed: true }, db)
    await finishWorkout(w, 2000, db)
    const rw = await startWorkout(alex, push.id, { startedAt: 3000 }, db)
    const rwe = (await db.workout_exercises.where('workout_id').equals(rw).first())!
    expect((await db.sets.where('workout_exercise_id').equals(rwe.id).first())?.weight).toBeNull()
  })
})

describe('beginner program', () => {
  it('creates an A/B full-body split once, with fixed reps and form notes', async () => {
    const id = await ensureBeginnerProgram(db)
    expect(await ensureBeginnerProgram(db)).toBe(id)
    expect((await db.splits.get(id))?.name).toBe(BEGINNER_SPLIT_NAME)
    const days = await db.split_days.where('split_id').equals(id).sortBy('position')
    expect(days.map((d) => d.label)).toEqual(['Full Body A', 'Full Body B'])
    const rows = await db.split_day_exercises.where('split_day_id').equals(days[0].id).toArray()
    expect(rows).toHaveLength(5)
    expect(rows.every((r) => r.rep_min === r.rep_max)).toBe(true)
    const goblet = (await db.exercises.where('name_key').equals('goblet squat').first())!
    expect(goblet.form_notes).toMatch(/dumbbell at your chest/)
  })

  it('gives linear progression: every rep hit → add weight', () => {
    const hint = progressionHint({
      lastSets: [1, 2, 3].map(() => ({ weight: 35, unit: 'lb' as const, reps: 8, type: 'normal' as const })),
      repMin: 8, repMax: 8, isLower: true, isAssisted: false,
      increments: { upperLb: 5, lowerLb: 10, upperKg: 2.5, lowerKg: 5 },
    })
    expect(hint).toMatchObject({ kind: 'increase', to: 45, repTarget: 8 })
  })
})
