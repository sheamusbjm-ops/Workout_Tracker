// My Gym rules: what earns coins, what unlocks equipment, what upgrades cost. Lives only inside My Gym.
// Every number here is an example until Sheamus settles the real ones.
import type { Equipment, SetType } from '../db/types'
import { isWorkingSet } from './stats'

export const COINS_PER_WORKOUT = 25

export interface GymExercise { name: string; equipment: Equipment; cardio?: string | null }
export interface GymSet { weight: number | null; reps: number | null; type: SetType; completed: boolean; duration_seconds?: number | null }
/** One finished workout: each exercise with its sets. */
export type GymWorkout = readonly { exercise: GymExercise; sets: readonly GymSet[] }[]

export interface Level { name: string; cost: number }
export interface GymItem {
  id: string
  name: string
  /** finished workouts with a matching exercise needed to unlock it */
  need: number
  /** "dumbbell" in "3 dumbbell workouts" */
  kind: string
  /** how to make a workout count */
  how: string
  matches: (e: GymExercise) => boolean
  /** the first level comes with the unlock */
  levels: readonly Level[]
  /** where it stands. Each spot holds one thing; the rest is in storage. */
  spot: Spot
}
export type Spot = 'front' | 'back'

// Exercises don't store their movement, so pressing and squats go by name.
// A custom exercise with a name of its own ("Big push") can't be recognized.
export const GYM_ITEMS: readonly GymItem[] = [
  {
    id: 'dumbbell-rack', name: 'Dumbbell rack', need: 3, kind: 'dumbbell', spot: 'front',
    how: 'Finish a workout with at least one dumbbell set.',
    matches: (e) => e.equipment === 'dumbbell',
    levels: [{ name: 'Basic', cost: 0 }, { name: 'Steel', cost: 60 }, { name: 'Elite', cost: 120 }],
  },
  {
    id: 'bench', name: 'Bench', need: 5, kind: 'pressing', spot: 'front',
    how: 'Finish a workout with a bench press, chest press or push up.',
    matches: (e) => /\b(bench|chest|floor) press\b|\bpush[ -]?ups?\b/i.test(e.name),
    levels: [{ name: 'Basic', cost: 0 }, { name: 'Steel', cost: 60 }, { name: 'Elite', cost: 120 }],
  },
  {
    id: 'power-rack', name: 'Power rack', need: 5, kind: 'squat', spot: 'back',
    how: 'Finish a workout with any kind of squat.',
    matches: (e) => /\bsquats?\b/i.test(e.name),
    levels: [{ name: 'Basic', cost: 0 }, { name: 'Steel', cost: 60 }, { name: 'Elite', cost: 120 }],
  },
]
export const gymItem = (id: string) => GYM_ITEMS.find((i) => i.id === id)

export interface Stage { name: string; at: number; adds: string }
export const STAGES: readonly Stage[] = [
  { name: 'Rookie', at: 0, adds: 'Your first room' },
  { name: 'Regular', at: 10, adds: 'Tally marks on the wall' },
  { name: 'Athlete', at: 30, adds: 'Trophies on the locker' },
  { name: 'Beast', at: 50, adds: 'A neon sign' },
]
export function stageFor(workouts: number): number {
  return STAGES.reduce((best, s, i) => (workouts >= s.at ? i : best), 0)
}

/** A set that was really done. Warm-ups and sets left open never count. */
export const setCounts = (s: GymSet, e: GymExercise) =>
  (e.cardio ? s.completed && s.type !== 'warmup' && (s.duration_seconds ?? 0) > 0 : isWorkingSet(s))

export const workoutCounts = (w: GymWorkout) => w.some((x) => x.sets.some((s) => setCounts(s, x.exercise)))
/** One workout counts once per achievement, however many matching sets it has. */
export const countsToward = (item: GymItem, w: GymWorkout) => w.some((x) => item.matches(x.exercise) && x.sets.some((s) => setCounts(s, x.exercise)))

export interface GymLine { kind: 'workout' | 'unlock' | 'upgrade' | 'badge'; amount: number; item: string | null; level: number | null }

export const balanceOf = (lines: readonly GymLine[]) => lines.reduce((n, l) => n + l.amount, 0)
/** 0 = not unlocked */
export const levelOf = (lines: readonly GymLine[], item: string) =>
  lines.reduce((best, l) => (l.item === item && l.level !== null ? Math.max(best, l.level) : best), 0)

export type UpgradeAnswer = { ok: true; cost: number } | { ok: false; why: 'locked' | 'owned' | 'skips' | 'short' | 'unknown' }

/** Can this item go to `level` right now? */
export function checkUpgrade(lines: readonly GymLine[], item: GymItem | undefined, level: number): UpgradeAnswer {
  const target = item?.levels[level - 1]
  if (!item || !target || level < 2) return { ok: false, why: 'unknown' }
  const now = levelOf(lines, item.id)
  if (now === 0) return { ok: false, why: 'locked' }
  if (now >= level) return { ok: false, why: 'owned' }
  if (level > now + 1) return { ok: false, why: 'skips' }
  if (balanceOf(lines) < target.cost) return { ok: false, why: 'short' }
  return { ok: true, cost: target.cost }
}

/** What someone put in each spot: an item, or null to keep it empty. A missing spot shows the first thing they own that fits. */
export type RoomPlan = Partial<Record<Spot, string | null>>

/** What stands in each spot right now, given the items that are unlocked. */
export function roomOf(plan: RoomPlan | null | undefined, owned: readonly string[]): Record<Spot, string | null> {
  const fits = (spot: Spot) => GYM_ITEMS.filter((i) => i.spot === spot && owned.includes(i.id)).map((i) => i.id)
  const stands = (spot: Spot) => {
    const wanted = plan?.[spot]
    if (wanted === null) return null
    return fits(spot).find((id) => id === wanted) ?? fits(spot)[0] ?? null
  }
  return { front: stands('front'), back: stands('back') }
}

export interface NextUp { id: string; title: string; note: string; have: number; need: number; href?: string }

/** The closest things to earn, nearest first: a piece of equipment, the next room, an upgrade. Only ever counts up. */
export function nextUp(gym: { coins: number; workouts: number; items: readonly { id: string; level: number; count: number }[] }): NextUp[] {
  const more = (n: number, what: string) => `${n} more ${what}${n === 1 ? '' : 's'}`
  const list: (NextUp & { away: number })[] = []
  for (const { id, level, count } of gym.items) {
    const item = gymItem(id)!
    if (level > 0) continue
    const have = Math.min(count, item.need), away = item.need - have
    list.push({ id, title: item.name, note: more(away, `${item.kind} workout`), have, need: item.need, href: `#/gym/${id}`, away })
  }
  const room = STAGES.find((s) => s.at > gym.workouts)
  if (room) list.push({ id: 'room', title: `${room.name} room`, note: `${room.adds} · ${more(room.at - gym.workouts, 'workout')}`, have: gym.workouts, need: room.at, away: room.at - gym.workouts })
  // One upgrade is enough here: the cheapest.
  const upgrade = gym.items.flatMap(({ id, level }) => {
    const item = gymItem(id)!, next = level > 0 ? item.levels[level] : undefined
    return next ? [{ item, next }] : []
  }).sort((a, b) => a.next.cost - b.next.cost)[0]
  if (upgrade) {
    const { item, next } = upgrade, short = Math.max(0, next.cost - gym.coins)
    list.push({
      id: 'upgrade', title: `${next.name} ${item.name.toLowerCase()}`, note: short === 0 ? 'You have enough coins' : more(short, 'coin'),
      have: next.cost - short, need: next.cost, href: `#/gym/${item.id}`, away: Math.ceil(short / COINS_PER_WORKOUT),
    })
  }
  return list.sort((a, b) => a.away - b.away).slice(0, 3).map(({ away: _, ...n }) => n)
}
