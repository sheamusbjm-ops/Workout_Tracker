import Dexie from 'dexie'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { exportBackup, restoreBackup } from './backup'
import { WorkoutDB } from './db'
import { buyUpgrade, loadGym, loadMilestones, logRestDay, syncGym, undoRestDay, wearKit } from './gym'
import { ensureSeeded } from './seed'
import * as s from './session'

const DAY = 86_400_000
const NOW = new Date(2026, 11, 23, 18).getTime()
let db: WorkoutDB
let me: number
let dumbbell: number
let barbell: number
const open: Dexie[] = []
beforeEach(async () => {
  db = new WorkoutDB(`gym-${Math.random()}`); open.push(db)
  await ensureSeeded(db)
  me = (await db.profiles.toCollection().first())!.id
  dumbbell = (await db.exercises.where('name_key').equals('bench press (dumbbell)').first())!.id
  barbell = (await db.exercises.where('name_key').equals('squat (barbell)').first())!.id
})
afterEach(async () => { for (const d of open.splice(0)) await d.delete() })

async function log(daysAgo: number, exercise = dumbbell, change: Parameters<typeof s.updateSet>[1] = {}, sourceKey: string | null = null) {
  const at = NOW - daysAgo * DAY
  const id = await s.startWorkout(me, null, { startedAt: at }, db)
  await s.addExerciseToWorkout(id, exercise, db)
  const we = (await db.workout_exercises.where('workout_id').equals(id).first())!
  for (const x of await db.sets.where('workout_exercise_id').equals(we.id).toArray()) await s.updateSet(x.id, { weight: 50, reps: 10, completed: true, ...change }, db)
  await db.workouts.update(id, { ended_at: at + 3600_000, source_key: sourceKey })
  return id
}
const medal = (tier: string, day: string, station = 'bench-press') => expect.objectContaining({ key: `medal:${station}:${tier}`, day })
const rack = async () => (await loadGym(me, db)).items.find((i) => i.id === 'dumbbell-rack')!

it('unlocks the rack on the third dumbbell workout and pays each workout once', async () => {
  await log(9); await log(7); await log(6, barbell)
  expect(await syncGym(me, NOW, db)).toEqual({ coins: 75, workouts: 3, unlocked: [], badges: ['first'], medals: [medal('bronze', '2026-12-17', 'squat-rack'), medal('bronze', '2026-12-14')] })
  expect(await rack()).toMatchObject({ level: 0, count: 2 })
  await log(5)
  expect(await syncGym(me, NOW, db)).toEqual({ coins: 25, workouts: 1, unlocked: ['dumbbell-rack'], badges: [], medals: [] })
  expect(await syncGym(me, NOW, db)).toEqual({ coins: 0, workouts: 0, unlocked: [], badges: [], medals: [] })
  expect(await loadGym(me, db)).toMatchObject({ coins: 100, workouts: 4, stage: 0 })
})

it('gives nothing for imports, warm-ups, unsaved sets or a workout still going', async () => {
  for (let i = 1; i < 6; i++) await log(i, dumbbell, {}, `hevy-${i}`)
  await log(10, dumbbell, { type: 'warmup' }); await log(11, dumbbell, { completed: false })
  await db.workouts.update(await log(0), { ended_at: null })
  expect(await syncGym(me, NOW, db)).toEqual({ coins: 0, workouts: 0, unlocked: [], badges: [], medals: [] })
  expect(await rack()).toMatchObject({ level: 0, count: 0 })
})

it('charges an upgrade once, however often and from wherever it is asked', async () => {
  for (const d of [9, 7, 5, 3, 2, 1]) await log(d) // 150 coins: enough to pay twice by mistake
  await syncGym(me, NOW, db)
  const tab2 = new WorkoutDB(db.name); open.push(tab2)
  const answers = await Promise.all([buyUpgrade(me, 'dumbbell-rack', 2, NOW, db), buyUpgrade(me, 'dumbbell-rack', 2, NOW, tab2), buyUpgrade(me, 'dumbbell-rack', 2, NOW, db)])
  expect(answers.filter((a) => a.ok)).toHaveLength(1)
  expect(await loadGym(me, db)).toMatchObject({ coins: 90 })
  expect(await buyUpgrade(me, 'dumbbell-rack', 3, NOW, db)).toEqual({ ok: false, why: 'short' })
  // even a direct write is refused by storage
  await expect(db.gym_entries.add({ profile_id: me, key: 'upgrade:dumbbell-rack:2', kind: 'upgrade', amount: -60, item: 'dumbbell-rack', level: 2, workout_id: null, created_at: NOW })).rejects.toThrow()
  tab2.close()
})

it('pays once when two tabs collect at the same moment', async () => {
  for (const d of [9, 7, 5]) await log(d)
  const tab2 = new WorkoutDB(db.name); open.push(tab2)
  const got = await Promise.all([syncGym(me, NOW, db), syncGym(me, NOW, tab2)])
  expect(got.reduce((n, g) => n + g.coins, 0)).toBe(75)
  expect((await loadGym(me, db)).coins).toBe(75)
  tab2.close()
})

it('keeps what was earned when a workout is deleted or moved', async () => {
  const ids = [await log(9), await log(7), await log(5)]
  await syncGym(me, NOW, db)
  await s.deleteWorkout(ids[0], db)
  await s.setWorkoutTimes(ids[1], NOW - 20 * DAY, 3600_000, db)
  expect((await syncGym(me, NOW, db)).coins).toBe(0)
  expect(await loadGym(me, db)).toMatchObject({ coins: 75, workouts: 3 })
  expect(await rack()).toMatchObject({ level: 1, count: 2 })
})

it('comes back from a backup with the same coins, equipment and no second charge', async () => {
  for (const d of [9, 7, 5]) await log(d)
  await syncGym(me, NOW, db)
  const early = await exportBackup(db)
  await buyUpgrade(me, 'dumbbell-rack', 2, NOW, db)
  const late = await exportBackup(db)

  const phone = new WorkoutDB(`gym-${Math.random()}`); open.push(phone)
  await restoreBackup(JSON.parse(JSON.stringify(late)), phone)
  expect((await syncGym(me, NOW + DAY, phone)).coins).toBe(0)
  expect(await loadGym(me, phone)).toMatchObject({ coins: 15 })
  expect(await buyUpgrade(me, 'dumbbell-rack', 2, NOW, phone)).toEqual({ ok: false, why: 'owned' })
  // a backup from before the upgrade: the coins are back and so is the old rack
  await restoreBackup(JSON.parse(JSON.stringify(early)), phone)
  expect(await loadGym(me, phone)).toMatchObject({ coins: 75, items: [{ level: 1 }, {}, {}, {}] })
  // a backup from before My Gym existed
  const { gym_entries: _, ...old } = JSON.parse(JSON.stringify(late.tables))
  await restoreBackup({ ...late, tables: old }, phone)
  expect(await loadGym(me, phone)).toMatchObject({ coins: 0 })
  expect((await syncGym(me, NOW, phone)).coins).toBe(75)
})

it('still pays a new workout that gets a deleted one’s number on a restored phone', async () => {
  const id = await log(5)
  await syncGym(me, NOW, db)
  await s.deleteWorkout(id, db)
  await db.workouts.add({ id, profile_id: me, split_day_id: null, started_at: NOW + DAY, ended_at: NOW + DAY + 1, notes: '', title: '', source_key: null })
  const we = await db.workout_exercises.add({ workout_id: id, exercise_id: dumbbell, position: 0, notes: '', variant: null, superset_id: null })
  await db.sets.add({ workout_exercise_id: we, set_index: 0, weight: 50, unit: 'lb', reps: 8, type: 'normal', completed: true, rpe: null, distance: null, duration_seconds: null })
  expect((await syncGym(me, NOW + 2 * DAY, db)).coins).toBe(25)
})

it('never changes training data', async () => {
  for (const d of [9, 7, 5]) await log(d)
  const training = async () => { const { tables } = await exportBackup(db); return JSON.stringify({ ...tables, gym_entries: [] }) }
  const before = await training()
  await syncGym(me, NOW, db); await buyUpgrade(me, 'dumbbell-rack', 2, NOW, db); await loadGym(me, db)
  expect(await training()).toBe(before)
})

it('gives each badge once, from two tabs, after more records and on a restored phone', async () => {
  await log(20); await log(18, dumbbell, { weight: 60 })
  const tab2 = new WorkoutDB(db.name); open.push(tab2)
  const got = await Promise.all([syncGym(me, NOW, db), syncGym(me, NOW, tab2)])
  expect(got.flatMap((g) => g.badges)).toEqual(['pr'])
  tab2.close()
  await log(16, dumbbell, { weight: 70 })
  expect((await syncGym(me, NOW, db)).badges).toEqual([])
  await expect(db.gym_entries.add({ profile_id: me, key: 'badge:pr', kind: 'badge', amount: 0, item: 'pr', level: null, workout_id: null, created_at: NOW })).rejects.toThrow()
  const phone = new WorkoutDB(`gym-${Math.random()}`); open.push(phone)
  await restoreBackup(JSON.parse(JSON.stringify(await exportBackup(db))), phone)
  expect((await syncGym(me, NOW, phone)).badges).toEqual([])
  expect(await loadGym(me, phone, NOW)).toMatchObject({ badges: ['pr'], coins: 75 })
})

it('keeps a badge when its workout is deleted or the goal changes', async () => {
  await db.profiles.update(me, { training_days: 1 })
  const ids = [await log(14), await log(7)]
  expect((await syncGym(me, NOW, db)).badges).toEqual(['streak'])
  await s.deleteWorkout(ids[0], db); await db.profiles.update(me, { training_days: 6 })
  await syncGym(me, NOW, db)
  expect(await loadGym(me, db, NOW)).toMatchObject({ badges: ['streak'], goal: 6 })
})

it('acts out only what was logged in SHEA today', async () => {
  await log(1); await log(0.1, dumbbell, {}, 'hevy-today')
  expect((await loadGym(me, db, NOW)).today).toEqual([])
  const id = await log(0.2)
  await db.workout_reviews.add({ workout_id: id, profile_id: me, created_at: NOW - 60_000 } as never)
  await db.food_entries.add({ profile_id: me, day: '2026-12-23', logged_at: NOW - 9 * 3600_000 } as never)
  expect((await loadGym(me, db, NOW)).today).toEqual(['eat', 'train', 'check-in'])
  expect((await loadGym(me, db, NOW + DAY)).today).toEqual([])
})

it('compares with imported workouts for badges, and still pays only for the ones done here', async () => {
  await log(9, dumbbell, { weight: 60 }, 'hevy:1')
  expect(await syncGym(me, NOW, db)).toMatchObject({ coins: 0, workouts: 0, badges: [] })
  await log(3, dumbbell, { weight: 55 })
  expect((await syncGym(me, NOW, db)).badges).toEqual([]) // not better than the imported 60
  await log(2, dumbbell, { weight: 65 })
  expect(await syncGym(me, NOW, db)).toMatchObject({ coins: 25, workouts: 1, badges: ['pr'] })
  expect(await loadGym(me, db, NOW)).toMatchObject({ workouts: 2, coins: 50 })
})



it('gives medals for workouts done here, once, and keeps them after a delete and in a backup', async () => {
  // Twelve chest days, the first of them 33 days ago: Bronze that day, Silver when the 30 days were over.
  const ids: number[] = []
  for (let i = 0; i < 12; i++) ids.push(await log(33 - i * 2))
  await log(400, dumbbell, {}, 'hevy-1') // imported: never counts
  const first = await syncGym(me, NOW, db)
  expect(first.medals).toEqual([medal('bronze', '2026-11-20'), medal('silver', '2026-12-20')])
  expect((await syncGym(me, NOW, db)).medals).toEqual([])
  let gym = await loadGym(me, db, NOW)
  expect(gym.stations.find((p) => p.station.id === 'bench-press')).toMatchObject({ days: 12, firstDay: '2026-11-20', top: { id: 'silver' }, next: { id: 'gold' } })
  expect(gym.stations.find((p) => p.station.id === 'squat-rack')).toMatchObject({ days: 0, top: null })
  expect(gym.coins).toBe(300) // medals pay nothing
  await s.deleteWorkout(ids[0], db); await s.deleteWorkout(ids[1], db)
  await restoreBackup(JSON.parse(JSON.stringify(await exportBackup(db))), db)
  expect((await syncGym(me, NOW, db)).medals).toEqual([])
  gym = await loadGym(me, db, NOW)
  expect(gym.stations.find((p) => p.station.id === 'bench-press')).toMatchObject({ days: 10, top: { id: 'silver', earnedOn: '2026-12-20' } })
})

it('gives each medal once when two tabs open together, and a time medal without training', async () => {
  for (let i = 0; i < 12; i++) await log(20 - i)
  const tab2 = new WorkoutDB(db.name); open.push(tab2)
  const got = await Promise.all([syncGym(me, NOW, db), syncGym(me, NOW, tab2)])
  expect(got.flatMap((g) => g.medals.map((m) => m.tier))).toEqual(['bronze'])
  expect((await syncGym(me, NOW + 9 * DAY, db)).medals).toEqual([])
  expect((await syncGym(me, NOW + 10 * DAY, db)).medals).toEqual([medal('silver', '2027-01-02')])
})

it('logs a rest day once, takes it back, and lets training win', async () => {
  await log(1); await log(2)
  expect(await logRestDay(me, NOW, db)).toBe(true)
  expect(await logRestDay(me, NOW, db)).toBe(true)
  expect(await db.gym_entries.filter((l) => l.kind === 'rest').count()).toBe(1)
  expect([...(await loadGym(me, db, NOW)).days].sort()).toEqual([['2026-12-21', 'trained'], ['2026-12-22', 'trained'], ['2026-12-23', 'rest']])
  await undoRestDay(me, NOW + DAY, db) // yesterday's stays
  expect((await loadGym(me, db, NOW)).days.get('2026-12-23')).toBe('rest')
  await undoRestDay(me, NOW, db)
  expect((await loadGym(me, db, NOW)).days.has('2026-12-23')).toBe(false)
  await logRestDay(me, NOW, db)
  await log(0.1)
  const gym = await loadGym(me, db, NOW)
  expect(gym.days.get('2026-12-23')).toBe('trained')
  expect(gym.trainedAt).toBe('bench-press')
  await undoRestDay(me, NOW, db)
  expect(await logRestDay(me, NOW, db)).toBe(false)
  expect((await loadGym(me, db, NOW)).coins).toBe(0) // rest pays nothing, and nothing was collected yet
})

it('finds PRs and first tries at their own station, with imports only as the past to beat', async () => {
  await log(300, barbell, { weight: 80 }, 'hevy-1')
  await log(5); await log(4, barbell, { weight: 70 }); await log(3, barbell, { weight: 90 })
  const squat = await loadMilestones(me, 'squat-rack', db, NOW)
  expect(squat.prs.map((a) => a.day)).toEqual(['2026-12-20'])
  expect(squat.tries).toEqual([])
  expect((await loadMilestones(me, 'bench-press', db, NOW)).tries).toHaveLength(1)
})

it('lets the player wear only outfits that are earned', async () => {
  await log(9); await log(7)
  await syncGym(me, NOW, db)
  expect(await wearKit(me, 'beast', db)).toBe(false)
  expect((await db.profiles.get(me))!.player_look).toBeNull()
  expect(await wearKit(me, 'court', db)).toBe(true)
  expect((await db.profiles.get(me))!.player_look).toMatchObject({ shirt: 'blue', band: 'white', hair: 'short' })
})
