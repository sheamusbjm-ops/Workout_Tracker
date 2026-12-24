// My Gym storage. Coins and equipment are lines in one list that is only ever added to: the balance is their sum.
// Training data is read here and never written.
import { db as defaultDb, type WorkoutDB } from './db'
import { readMany } from './readMany'
import { BADGES, earnedBadges, type BadgeId, type HistoryWorkout } from '../logic/badges'
import type { Act } from '../logic/playerSheet'
import { kitEarned, KITS, wear } from '../logic/kits'
import { readLook } from '../logic/look'
import type { GymEntry } from './types'
import {
  balanceOf, checkUpgrade, COINS_PER_WORKOUT, countsToward, GYM_ITEMS, gymItem, levelOf, roomOf, stageFor, workoutCounts, type Spot, type UpgradeAnswer,
} from '../logic/gym'

const mine = (profileId: number, db: WorkoutDB) => db.gym_entries.where('profile_id').equals(profileId)

/**
 * Finished workouts, oldest first. Imported ones carry a source key: they are history to compare with, but never earn
 * anything. Leave them out where they don't matter, because an imported history can be long.
 */
async function finishedWorkouts(profileId: number, db: WorkoutDB, imported: boolean) {
  const workouts = await db.workouts.where('profile_id').equals(profileId)
    .filter((w) => w.ended_at !== null && (imported || w.source_key == null)).sortBy('started_at')
  const wes = await readMany(db.workout_exercises, 'workout_id', workouts.map((w) => w.id))
  const sets = await readMany(db.sets, 'workout_exercise_id', wes.map((we) => we.id))
  const exercises = new Map((await db.exercises.bulkGet([...new Set(wes.map((we) => we.exercise_id))])).flatMap((e) => (e ? [[e.id, e]] : [])))
  const setsOf = new Map<number, typeof sets>()
  for (const s of sets) setsOf.set(s.workout_exercise_id, [...(setsOf.get(s.workout_exercise_id) ?? []), s])
  const byWorkout = new Map<number, HistoryWorkout['lifts'][number][]>()
  for (const we of wes) {
    const exercise = exercises.get(we.exercise_id)
    if (!exercise) continue
    const list = byWorkout.get(we.workout_id) ?? []
    list.push({ exerciseId: we.exercise_id, variant: we.variant, exercise, sets: setsOf.get(we.id) ?? [] })
    byWorkout.set(we.workout_id, list)
  }
  return workouts.map((w) => ({ id: w.id, started_at: w.started_at, shea: w.source_key == null, content: byWorkout.get(w.id) ?? [] }))
    .filter((w) => workoutCounts(w.content))
}

/**
 * Pay for workouts that haven't been paid yet and hand out unlocks. Safe to run any time, any number of times.
 * What was earned stays, even if a workout is deleted later.
 */
export async function syncGym(profileId: number, now = Date.now(), db: WorkoutDB = defaultDb): Promise<{ coins: number; workouts: number; unlocked: string[]; badges: BadgeId[] }> {
  // One read-write transaction: a second tab waits for this one, then sees what it added.
  return db.transaction('rw', [db.gym_entries, db.workouts, db.workout_exercises, db.sets, db.exercises, db.profiles], async () => {
    const lines = await mine(profileId, db).toArray()
    const workouts = await finishedWorkouts(profileId, db, false)
    // Only a badge still to be earned, by a workout done here, needs the imported past.
    const badgesLeft = BADGES.some((b) => !lines.some((l) => l.kind === 'badge' && l.item === b.id))
    const all = badgesLeft && workouts.length > 0 ? await finishedWorkouts(profileId, db, true) : workouts
    const add: Omit<GymEntry, 'id'>[] = []
    for (const w of workouts) {
      // Moving a paid workout to another date doesn't pay again. The date check is for a restored phone,
      // where a new workout can get the number of one that was deleted.
      if (lines.some((l) => l.workout_id === w.id && w.started_at <= l.created_at)) continue
      add.push({ profile_id: profileId, key: `workout:${w.id}:${w.started_at}`, kind: 'workout', amount: COINS_PER_WORKOUT, item: null, level: null, workout_id: w.id, created_at: now })
    }
    const unlocked: string[] = []
    for (const item of GYM_ITEMS) {
      if (levelOf(lines, item.id) > 0 || workouts.filter((w) => countsToward(item, w.content)).length < item.need) continue
      unlocked.push(item.id)
      add.push({ profile_id: profileId, key: `unlock:${item.id}`, kind: 'unlock', amount: 0, item: item.id, level: 1, workout_id: null, created_at: now })
    }
    const goal = (await db.profiles.get(profileId))?.training_days ?? null
    const badges = earnedBadges(all.map((w) => ({ at: w.started_at, shea: w.shea, lifts: w.content })), goal)
      .filter((id) => !lines.some((l) => l.kind === 'badge' && l.item === id))
    for (const id of badges) add.push({ profile_id: profileId, key: `badge:${id}`, kind: 'badge', amount: 0, item: id, level: null, workout_id: null, created_at: now })
    if (add.length > 0) await db.gym_entries.bulkAdd(add)
    const paid = add.filter((a) => a.kind === 'workout')
    return { coins: paid.reduce((n, a) => n + a.amount, 0), workouts: paid.length, unlocked, badges }
  })
}

export interface Gym {
  coins: number
  workouts: number
  stage: number
  /** level 0 = locked */
  items: { id: string; level: number; count: number }[]
  /** what stands where; the rest is in storage */
  room: Record<Spot, string | null>
  badges: BadgeId[]
  /** training days a week from the profile, which the streak badge needs */
  goal: number | null
  /** what was logged today, oldest first, each kind once */
  today: Act[]
}

const ownedIn = (lines: readonly GymEntry[]) => GYM_ITEMS.map((i) => i.id).filter((id) => levelOf(lines, id) > 0)
const badgesIn = (lines: readonly GymEntry[]) => BADGES.map((b) => b.id).filter((id) => lines.some((l) => l.kind === 'badge' && l.item === id))

/** What the player acts out: only things logged in SHEA today. Imports and health data are never looked at. */
async function loggedToday(profileId: number, now: number, db: WorkoutDB): Promise<Act[]> {
  const midnight = new Date(now); midnight.setHours(0, 0, 0, 0)
  const today = (t: number | null) => t !== null && t >= midnight.getTime() && t <= now
  const [workouts, food, reviews] = await Promise.all([
    db.workouts.where('profile_id').equals(profileId).filter((w) => w.source_key == null && today(w.ended_at)).toArray(),
    db.food_entries.where('profile_id').equals(profileId).filter((f) => today(f.logged_at)).toArray(),
    db.workout_reviews.where('profile_id').equals(profileId).filter((r) => today(r.created_at)).toArray(),
  ])
  const last = (times: number[]) => Math.max(...times)
  return ([['train', workouts.map((w) => w.ended_at!)], ['eat', food.map((f) => f.logged_at)], ['check-in', reviews.map((r) => r.created_at)]] as [Act, number[]][])
    .filter(([, times]) => times.length > 0).sort((a, b) => last(a[1]) - last(b[1])).map(([act]) => act)
}

export async function loadGym(profileId: number, db: WorkoutDB = defaultDb, now = Date.now()): Promise<Gym> {
  const lines = await mine(profileId, db).toArray()
  const done = await finishedWorkouts(profileId, db, false)
  // Paid workouts, not current ones: a room never goes back a stage.
  const workouts = lines.filter((l) => l.kind === 'workout').length
  const profile = await db.profiles.get(profileId)
  return {
    room: roomOf(profile?.gym_room, ownedIn(lines)),
    coins: balanceOf(lines), workouts, stage: stageFor(workouts),
    items: GYM_ITEMS.map((i) => ({ id: i.id, level: levelOf(lines, i.id), count: done.filter((w) => countsToward(i, w.content)).length })),
    badges: badgesIn(lines),
    goal: profile?.training_days ?? null,
    today: await loggedToday(profileId, now, db),
  }
}

/**
 * Buy one upgrade. The level, the balance and the charge are checked and written together, and storage refuses
 * a second line for the same level, so two taps or two tabs can only ever pay once.
 */
export async function buyUpgrade(profileId: number, itemId: string, level: number, now = Date.now(), db: WorkoutDB = defaultDb): Promise<UpgradeAnswer> {
  return db.transaction('rw', db.gym_entries, async () => {
    const answer = checkUpgrade(await mine(profileId, db).toArray(), gymItem(itemId), level)
    if (answer.ok) {
      await db.gym_entries.add({
        profile_id: profileId, key: `upgrade:${itemId}:${level}`, kind: 'upgrade', amount: -answer.cost, item: itemId, level, workout_id: null, created_at: now,
      })
    }
    return answer
  })
}

/** Stand an unlocked item in its spot, or put it in storage. Whatever stood there goes to storage; nothing is ever lost. */
export async function placeItem(profileId: number, itemId: string, inRoom: boolean, db: WorkoutDB = defaultDb): Promise<boolean> {
  return db.transaction('rw', [db.profiles, db.gym_entries], async () => {
    const item = gymItem(itemId), owned = ownedIn(await mine(profileId, db).toArray())
    const profile = await db.profiles.get(profileId)
    if (!item || !profile || !owned.includes(itemId)) return false
    // Storing something that isn't out must not clear away what is.
    if (!inRoom && roomOf(profile.gym_room, owned)[item.spot] !== itemId) return true
    await db.profiles.update(profileId, { gym_room: { ...profile.gym_room, [item.spot]: inRoom ? itemId : null } })
    return true
  })
}

/** Put on an earned outfit. Only the shirt, headband and shoes change. */
export async function wearKit(profileId: number, kitId: string, db: WorkoutDB = defaultDb): Promise<boolean> {
  return db.transaction('rw', [db.profiles, db.gym_entries], async () => {
    const kit = KITS.find((k) => k.id === kitId), lines = await mine(profileId, db).toArray()
    const profile = await db.profiles.get(profileId)
    if (!kit || !profile || !kitEarned(kit, { workouts: lines.filter((l) => l.kind === 'workout').length, badges: badgesIn(lines) })) return false
    await db.profiles.update(profileId, { player_look: wear(readLook(profile.player_look), kit) })
    return true
  })
}
