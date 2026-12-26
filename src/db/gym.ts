// My Gym storage. Coins, equipment, badges and medals are lines in one list that is only ever added to: the balance is
// their sum. The one thing that can be taken back is a rest day, on the day itself.
// Training data is read here and never written.
import { db as defaultDb, type WorkoutDB } from './db'
import { readMany } from './readMany'
import { BADGES, earnedBadges, type BadgeId } from '../logic/badges'
import { dayKey } from '../logic/day'
import type { Act } from '../logic/playerSheet'
import { kitEarned, KITS, wear } from '../logic/kits'
import { readLook } from '../logic/look'
import type { GymEntry } from './types'
import {
  balanceOf, checkUpgrade, COINS_PER_WORKOUT, countsToward, GYM_ITEMS, gymItem, levelOf, stageFor, workoutCounts, type UpgradeAnswer,
} from '../logic/gym'
import {
  dayStatuses, medalsDue, progressAt, settle, stationOf, STATIONS, type Award, type StationId, type StationLift, type StationProgress, type StationRecord, type TierId,
} from '../logic/stations'

const mine = (profileId: number, db: WorkoutDB) => db.gym_entries.where('profile_id').equals(profileId)

/**
 * Finished workouts, oldest first. Imported ones carry a source key: they are history to compare with, but never earn
 * anything. Leave them out where they don't matter, because an imported history can be long.
 */
async function finishedWorkouts(profileId: number, db: WorkoutDB, imported: boolean, since = -Infinity) {
  const workouts = await db.workouts.where('[profile_id+started_at]').between([profileId, since], [profileId, Infinity], true, true)
    .filter((w) => w.ended_at !== null && (imported || w.source_key == null)).sortBy('started_at')
  const wes = await readMany(db.workout_exercises, 'workout_id', workouts.map((w) => w.id))
  const sets = await readMany(db.sets, 'workout_exercise_id', wes.map((we) => we.id))
  const exercises = new Map((await db.exercises.bulkGet([...new Set(wes.map((we) => we.exercise_id))])).flatMap((e) => (e ? [[e.id, e]] : [])))
  const setsOf = new Map<number, typeof sets>()
  for (const s of sets) setsOf.set(s.workout_exercise_id, [...(setsOf.get(s.workout_exercise_id) ?? []), s])
  const byWorkout = new Map<number, StationLift[]>()
  for (const we of wes) {
    const exercise = exercises.get(we.exercise_id)
    if (!exercise) continue
    const list = byWorkout.get(we.workout_id) ?? []
    list.push({ exerciseId: we.exercise_id, variant: we.variant, exercise, sets: setsOf.get(we.id) ?? [] })
    byWorkout.set(we.workout_id, list)
  }
  return workouts.map((w) => ({ id: w.id, started_at: w.started_at, ended_at: w.ended_at, shea: w.source_key == null, content: byWorkout.get(w.id) ?? [] }))
    .filter((w) => workoutCounts(w.content))
}

/** The same history, the way the stations read it. */
const recordOf = (lines: readonly GymEntry[], workouts: Awaited<ReturnType<typeof finishedWorkouts>>): StationRecord => ({
  enrolled_at: 0,
  sessions: workouts.map((w) => ({ id: String(w.id), started_at: w.started_at, ended_at: w.ended_at, day: dayKey(w.started_at), source: w.shea ? 'shea' : 'import', lifts: w.content })),
  rest: lines.flatMap((l) => (l.kind === 'rest' && l.day ? [l.day] : [])),
  awards: lines.flatMap((l) => {
    if (l.kind !== 'medal' || !l.item || !l.day) return []
    const [station, tier] = l.item.split(':') as [StationId, TierId]
    return [{ key: l.key, station, kind: 'medal' as const, tier, exercise: null, day: l.day }]
  }),
})

/**
 * Pay for workouts that haven't been paid yet and hand out unlocks. Safe to run any time, any number of times.
 * What was earned stays, even if a workout is deleted later.
 */
export async function syncGym(profileId: number, now = Date.now(), db: WorkoutDB = defaultDb): Promise<{ coins: number; workouts: number; unlocked: string[]; badges: BadgeId[]; medals: Award[] }> {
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
    const record = recordOf(lines, workouts)
    const medals = medalsDue(record, dayKey(now)).filter((m) => !record.awards.some((a) => a.key === m.key))
    for (const m of medals) add.push({ profile_id: profileId, key: m.key, kind: 'medal', amount: 0, item: `${m.station}:${m.tier}`, level: null, workout_id: null, created_at: now, day: m.day })
    if (add.length > 0) await db.gym_entries.bulkAdd(add)
    const paid = add.filter((a) => a.kind === 'workout')
    return { coins: paid.reduce((n, a) => n + a.amount, 0), workouts: paid.length, unlocked, badges, medals }
  })
}

export interface Gym {
  coins: number
  workouts: number
  stage: number
  /** level 0 = locked */
  items: { id: string; level: number; count: number }[]
  /** medals and progress, in the order of STATIONS */
  stations: StationProgress[]
  /** every day with training or a logged rest day */
  days: ReadonlyMap<string, 'trained' | 'rest'>
  /** where most of today's last workout was done */
  trainedAt: StationId | null
  badges: BadgeId[]
  /** training days a week from the profile, which the streak badge needs */
  goal: number | null
  /** what was logged today, oldest first, each kind once */
  today: Act[]
}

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
  const record = recordOf(lines, done), today = dayKey(now)
  const latest = record.sessions.findLast((x) => x.day === today)?.lifts.map((l) => stationOf(l.exercise.primary_muscle)) ?? []
  const times = (id: StationId) => latest.filter((x) => x === id).length
  return {
    stations: STATIONS.map((at) => progressAt(record, at, today)),
    days: dayStatuses(record),
    trainedAt: STATIONS.map((x) => x.id).filter((id) => times(id) > 0).sort((a, b) => times(b) - times(a))[0] ?? null,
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

/** PRs and first tries at one station, latest first. They need the imported past to compare with, so only its own page asks. */
export async function loadMilestones(profileId: number, station: StationId, db: WorkoutDB = defaultDb, now = Date.now()): Promise<{ prs: Award[]; tries: Award[] }> {
  const found = settle({ ...recordOf([], await finishedWorkouts(profileId, db, true)), awards: [] }, now).awards.filter((a) => a.station === station)
    .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0))
  return { prs: found.filter((a) => a.kind === 'pr'), tries: found.filter((a) => a.kind === 'new') }
}

/** Log today as a rest day. Only when nothing was trained yet; a workout later today takes its place. */
export async function logRestDay(profileId: number, now = Date.now(), db: WorkoutDB = defaultDb): Promise<boolean> {
  const day = dayKey(now), midnight = new Date(now); midnight.setHours(0, 0, 0, 0)
  return db.transaction('rw', [db.gym_entries, db.workouts, db.workout_exercises, db.sets, db.exercises], async () => {
    if (await db.gym_entries.where({ profile_id: profileId, key: `rest:${day}` }).count()) return true
    if ((await finishedWorkouts(profileId, db, false, midnight.getTime())).some((w) => dayKey(w.started_at) === day)) return false
    await db.gym_entries.add({ profile_id: profileId, key: `rest:${day}`, kind: 'rest', amount: 0, item: null, level: null, workout_id: null, created_at: now, day })
    return true
  })
}
/** Take today's rest day back. Earlier days stay as they were. */
export const undoRestDay = (profileId: number, now = Date.now(), db: WorkoutDB = defaultDb) =>
  db.gym_entries.where({ profile_id: profileId, key: `rest:${dayKey(now)}` }).delete()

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
