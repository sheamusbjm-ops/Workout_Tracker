// Joins between the profile, nutrition and coach work that no single branch could test.
import Dexie from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'
import { exportBackup, restoreBackup } from './backup'
import { addMessage, saveProposal } from './coach'
import { loadSnapshot } from './coachData'
import { WorkoutDB } from './db'
import { addEntry, saveTarget } from './nutrition'
import { getActiveProfile } from './profile'
import { updateProfile } from './repo'
import { ensureSeeded } from './seed'
import { localDay, weekSummary } from '../logic/coachWeek'
import { lastFullWeek } from '../logic/coachData'
import { ruleReply } from '../logic/coachRules'

/** The schema the live app (a15cd54) shipped with. */
const LIVE_V3 = {
  profiles: '++id, name',
  exercises: '++id, &name_key, primary_muscle, is_custom',
  splits: '++id, name',
  split_days: '++id, split_id, [split_id+position]',
  split_day_exercises: '++id, split_day_id, exercise_id, [split_day_id+position]',
  workouts: '++id, profile_id, split_day_id, started_at, ended_at, &source_key, [profile_id+started_at]',
  workout_exercises: '++id, workout_id, exercise_id, [workout_id+position]',
  sets: '++id, workout_exercise_id, [workout_exercise_id+set_index]',
  settings: '&key',
  body_weights: '++id, profile_id, &[profile_id+date]',
  workout_reviews: '&workout_id, profile_id, created_at',
}
const OLD_TABLES = Object.keys(LIVE_V3)
const NEW_TABLES = ['foods', 'food_entries', 'nutrition_targets', 'coach_messages', 'coach_changes', 'coach_weeks', 'health_days', 'gym_entries']
const DAY = 86_400_000
const NOW = new Date(2026, 11, 23, 12).getTime()

/** A phone on the live version: one lifter, 30 finished workouts over 10 weeks. */
async function liveDevice(name: string) {
  const old = new Dexie(name)
  old.version(3).stores(LIVE_V3)
  await old.table('profiles').add({ id: 1, name: 'Alex', unit: 'lb', split_id: 1 })
  await old.table('splits').add({ id: 1, name: 'PPL / UL' })
  await old.table('split_days').add({ id: 1, split_id: 1, label: 'Push', position: 0 })
  await old.table('exercises').add({ id: 1, name: 'Bench Press (Barbell)', name_key: 'bench press (barbell)', primary_muscle: 'chest', secondary_muscles: ['triceps'], equipment: 'barbell', is_custom: false, is_assisted: false, is_lower: false, rest_seconds: null })
  await old.table('split_day_exercises').add({ id: 1, split_day_id: 1, exercise_id: 1, position: 0, target_sets: 3, rep_min: 6, rep_max: 10 })
  let setId = 1
  for (let i = 1; i <= 30; i++) {
    const at = NOW - (72 - i * 2.3) * DAY
    await old.table('workouts').add({ id: i, profile_id: 1, split_day_id: 1, started_at: at, ended_at: at + 3600_000, notes: '', title: 'Push', source_key: `w${i}` })
    await old.table('workout_exercises').add({ id: i, workout_id: i, exercise_id: 1, position: 0, notes: '', variant: null, superset_id: null })
    for (let s = 0; s < 3; s++) {
      await old.table('sets').add({ id: setId++, workout_exercise_id: i, set_index: s, weight: 135 + i, unit: 'lb', reps: 8, type: 'normal', completed: true, rpe: 8, distance: null, duration_seconds: null })
    }
  }
  await old.table('workout_reviews').add({ workout_id: 30, profile_id: 1, created_at: NOW - 3 * DAY, effort: 8, energy: 3, sleep: '7-8', fuel: 'meal', protein: 'yes', crowd: 'some', pain: 'none', lift_feel: {}, notes: '' })
  await old.table('body_weights').bulkAdd([{ profile_id: 1, date: NOW - 20 * DAY, weight: 182, unit: 'lb', fat_percent: null }, { profile_id: 1, date: NOW - 2 * DAY, weight: 180, unit: 'lb', fat_percent: null }])
  await old.table('settings').add({ key: 'activeProfileId', value: 1 })
  const before = Object.fromEntries(await Promise.all(OLD_TABLES.map(async (t) => [t, await old.table(t).toArray()])))
  old.close()
  return before
}

const dbs: WorkoutDB[] = []
const open = (name: string) => { const d = new WorkoutDB(name); dbs.push(d); return d }
afterEach(async () => { for (const d of dbs.splice(0)) await d.delete() })

describe('upgrading the live app to SHEA', () => {
  it('goes from v3 through v8 and the first start without losing a workout', async () => {
    const before = await liveDevice('combo-1')
    const db = open('combo-1')
    await ensureSeeded(db)
    expect(db.verno).toBe(8)
    for (const t of ['workouts', 'workout_exercises', 'sets', 'workout_reviews', 'body_weights', 'split_days']) {
      expect(await db.table(t).toArray(), t).toEqual(before[t])
    }
    const me = (await getActiveProfile(db))!
    expect(me.name).toBe('Alex')
    expect(me.interview_done_at).toBeNull()
    for (const t of ['food_entries', 'nutrition_targets', 'coach_messages', 'coach_changes', 'coach_weeks']) {
      expect(await db.table(t).count(), t).toBe(0)
    }
  })
})

describe('the coach reads the profile and the food log', () => {
  it('uses real profile answers and logged food in its snapshot, summary and chat', async () => {
    await liveDevice('combo-2')
    const db = open('combo-2')
    await ensureSeeded(db)
    await updateProfile(1, { age: 24, age_at: NOW, sex: 'male', height_cm: 180, goal: 'muscle', experience: 'intermediate', training_days: 5, activity: 'active', equipment: 'full_gym', injuries: [], diet: 'anything', allergies: [], interview_done_at: NOW }, db)
    const week = lastFullWeek(NOW)
    await saveTarget(1, localDay(week - 7 * DAY), { mode: 'manual', kcal: 2800, protein_g: 180, carbs_g: 300, fat_g: 80 }, db)
    for (let d = 0; d < 7; d++) {
      const day = localDay(week + d * DAY + 12 * 3600_000)
      await addEntry({ profile_id: 1, day, meal: 'lunch', food_ref: null, name: 'Chicken and rice', quantity: 1, serving_label: 'plate', kcal: 2600, protein_g: 120, carbs_g: 300, fat_g: 70 }, db)
    }
    const loaded = (await loadSnapshot(NOW, db))!
    const s = loaded.snapshot
    expect(loaded.profileId).toBe(1)
    expect(s.profile).toMatchObject({ name: 'Alex', age: 24, goal: 'muscle', training_days: 5 })
    expect(s.workouts).toHaveLength(30)
    const logged = s.nutrition.filter((n) => n.entry_count > 0)
    expect(logged.length).toBeGreaterThanOrEqual(7)
    expect(logged[0].target).toMatchObject({ kcal: 2800, protein_g: 180 })

    const summary = weekSummary(s, week)
    const food = summary.sections.find((x) => x.id === 'nutrition')
    expect(food, JSON.stringify(summary.sections.map((x) => x.id))).toBeDefined()
    expect(food!.points.map((p) => p.text).join(' ')).toMatch(/120/)

    const reply = ruleReply({ text: 'am I eating enough protein?', snapshot: s, history: [], lastTopic: null })
    expect(reply.text).toMatch(/averaged 120 g/)
  })
})

describe('backup and restore', () => {
  it('round-trips every table, the new ones included', async () => {
    await liveDevice('combo-3')
    const db = open('combo-3')
    await ensureSeeded(db)
    await updateProfile(1, { age: 24, age_at: NOW, goal: 'strength' }, db)
    await addEntry({ profile_id: 1, day: '2026-12-22', meal: 'dinner', food_ref: null, name: 'Steak', quantity: 1, serving_label: '8 oz', kcal: 600, protein_g: 60, carbs_g: 0, fat_g: 40 }, db)
    await saveTarget(1, '2026-12-01', { mode: 'manual', kcal: 2800, protein_g: 180, carbs_g: null, fat_g: null }, db)
    await addMessage({ profile_id: 1, role: 'user', text: 'How is my bench?' }, db)
    await saveProposal(1, { key: 'k', title: 't', reason: 'r', change: { kind: 'light_week' } as never }, 'chat', null, db)
    await db.coach_weeks.add({ profile_id: 1, week_start: lastFullWeek(NOW), opened_at: NOW } as never)

    const file = JSON.parse(JSON.stringify(await exportBackup(db)))
    for (const t of NEW_TABLES) expect(file.tables[t], t).toBeDefined()

    const fresh = open('combo-3b')
    await ensureSeeded(fresh)
    await restoreBackup(file, fresh)
    for (const t of [...OLD_TABLES, ...NEW_TABLES]) {
      expect(await fresh.table(t).toArray(), t).toEqual(await db.table(t).toArray())
    }
    expect((await getActiveProfile(fresh))?.goal).toBe('strength')
  })

  it('restores a backup made on the live version', async () => {
    await liveDevice('combo-4')
    const old = new Dexie('combo-4'); old.version(3).stores(LIVE_V3)
    const tables = Object.fromEntries(await Promise.all(OLD_TABLES.map(async (t) => [t, await old.table(t).toArray()])))
    old.close(); await Dexie.delete('combo-4')
    const db = open('combo-4b')
    await ensureSeeded(db)
    const res = await restoreBackup({ format: (await exportBackup(db)).format, version: 1, exported_at: '2026-12-20T00:00:00Z', tables }, db)
    expect(res.workouts).toBe(30)
    expect(await db.sets.count()).toBe(90)
    expect((await getActiveProfile(db))?.name).toBe('Alex')
    expect(await db.food_entries.count()).toBe(0)
  })
})
