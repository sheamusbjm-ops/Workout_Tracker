// My Gym stations: each one has its own medals, earned over years by coming back, never by lifting heavier.
// PROVISIONAL: the numbers and the three choices in STATION_RULES are samples until Sheamus settles them.
import type { Muscle } from '../db/muscles'
import { bestSet, type Result } from './compare'
import { addDays, dayKey } from './day'
import type { HistoryLift } from './badges'
import { setCounts } from './gym'

export type StationId = 'squat-rack' | 'bench-press' | 'pull-up-bar' | 'dumbbells'
export interface Station { id: StationId; name: string; trains: string; day: string; muscles: readonly Muscle[] }

/** An exercise belongs to the station of its primary muscle. Abs, obliques and exercises without a muscle belong to none. */
export const STATIONS: readonly Station[] = [
  { id: 'squat-rack', name: 'Squat rack', trains: 'Lower body', day: 'lower-body day', muscles: ['quads', 'hamstrings', 'glutes', 'adductors', 'abductors', 'calves'] },
  { id: 'bench-press', name: 'Bench press', trains: 'Chest', day: 'chest day', muscles: ['chest'] },
  { id: 'pull-up-bar', name: 'Pull-up bar', trains: 'Back', day: 'back day', muscles: ['lats', 'upper_back', 'traps', 'lower_back'] },
  { id: 'dumbbells', name: 'Dumbbell rack', trains: 'Shoulders & arms', day: 'shoulder or arm day', muscles: ['front_delts', 'side_delts', 'rear_delts', 'biceps', 'triceps', 'forearms'] },
]
export const station = (id: string | undefined) => STATIONS.find((s) => s.id === id)
export const stationOf = (primaryMuscle: string): StationId | null =>
  STATIONS.find((s) => (s.muscles as readonly string[]).includes(primaryMuscle))?.id ?? null

export type TierId = 'bronze' | 'silver' | 'gold' | 'diamond' | 'emerald'
/** `days` = different days trained at the station. `elapsed` = calendar days since the first of them. Both are needed. */
export interface Tier { id: TierId; name: string; days: number; elapsed: number }
export interface StationRules {
  tiers: readonly Tier[]
  /** count workouts from before someone started with stations */
  beforeEnrolling: boolean
  /** count workouts typed in afterwards */
  backfills: boolean
  /** keep = an earned award stays when a workout is edited or deleted; recheck = it has to hold up again */
  afterEdit: 'keep' | 'recheck'
}
export const STATION_RULES: StationRules = {
  tiers: [
    { id: 'bronze', name: 'Bronze', days: 1, elapsed: 0 },
    { id: 'silver', name: 'Silver', days: 12, elapsed: 30 },
    { id: 'gold', name: 'Gold', days: 50, elapsed: 180 },
    { id: 'diamond', name: 'Diamond', days: 120, elapsed: 365 },
    { id: 'emerald', name: 'Emerald', days: 240, elapsed: 1095 },
  ],
  beforeEnrolling: true,
  backfills: true,
  afterEdit: 'keep',
}

export type StationLift = Omit<HistoryLift, 'exercise'> & { exercise: HistoryLift['exercise'] & { primary_muscle: string } }
export interface Session {
  id: string
  started_at: number
  /** null = still going */
  ended_at: number | null
  /** The local day it started, written down once, so travel and clock changes never move it. */
  day: string
  source: 'shea' | 'backfill' | 'import'
  lifts: readonly StationLift[]
}
export interface Award {
  /** unique: the same award can't be added twice */
  key: string
  station: StationId
  kind: 'medal' | 'pr' | 'new'
  tier: TierId | null
  exercise: string | null
  day: string
}
export interface StationRecord { enrolled_at: number; sessions: readonly Session[]; rest: readonly string[]; awards: readonly Award[] }

export const enroll = (now: number): StationRecord => ({ enrolled_at: now, sessions: [], rest: [], awards: [] })

/** Calendar days from one day to another. Counted in UTC, where every day has 24 hours. */
export function daysBetween(from: string, to: string): number {
  const at = (day: string) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d) }
  return Math.round((at(to) - at(from)) / 86_400_000)
}

const doneLifts = (s: Session) => s.lifts.filter((l) => l.sets.some((x) => setCounts(x, l.exercise)))

/** Does this workout count at all: finished, with a real set, and allowed by the rules? */
function credited(record: StationRecord, s: Session, rules: StationRules): boolean {
  return s.ended_at !== null && s.source !== 'import' && (rules.backfills || s.source !== 'backfill')
    && (rules.beforeEnrolling || s.started_at >= record.enrolled_at) && doneLifts(s).length > 0
}

/** The days that count for a station, oldest first, each once. */
export function stationDays(record: StationRecord, id: StationId, today: string, rules = STATION_RULES): string[] {
  const days = record.sessions
    .filter((s) => s.day <= today && credited(record, s, rules) && doneLifts(s).some((l) => stationOf(l.exercise.primary_muscle) === id))
    .map((s) => s.day)
  return [...new Set(days)].sort()
}

/** The day a tier was reached, or null. It can be a day without training: the last gate may be time. */
function reachedOn(days: readonly string[], tier: Tier, today: string): string | null {
  if (days.length < tier.days) return null
  const count = days[tier.days - 1], time = addDays(days[0], tier.elapsed)
  const day = count > time ? count : time
  return day <= today ? day : null
}

/** PRs and first tries per station, by the same rules as the badges: imports are only the past to beat. */
function milestones(record: StationRecord, today: string, rules: StationRules): Award[] {
  const found: Award[] = []
  const tried = new Set<number>()
  const best = new Map<string, Result>()
  const finished = record.sessions.filter((s) => s.ended_at !== null && s.day <= today)
  for (const s of [...finished].sort((a, b) => a.started_at - b.started_at)) {
    const counts = credited(record, s, rules)
    const lifts = doneLifts(s)
    const triedBefore = new Set(tried)
    const sets = new Map<string, { lift: StationLift; sets: StationLift['sets'][number][] }>()
    for (const lift of lifts) {
      const at = stationOf(lift.exercise.primary_muscle)
      // In the very first workout everything is new, which is no discovery.
      if (counts && at && triedBefore.size > 0 && !tried.has(lift.exerciseId)) {
        found.push({ key: `new:${lift.exerciseId}`, station: at, kind: 'new', tier: null, exercise: lift.exercise.name, day: s.day })
      }
      tried.add(lift.exerciseId)
      if (lift.exercise.cardio) continue
      const key = `${lift.exerciseId}|${lift.variant ?? ''}`
      const same = sets.get(key)
      if (same) same.sets.push(...lift.sets)
      else sets.set(key, { lift, sets: [...lift.sets] })
    }
    for (const [key, { lift, sets: today }] of sets) {
      const was = best.get(key)
      // The old best comes first and wins ties, so a different best is a better one.
      const old = was?.kind === 'lift' ? [{ weight: was.weight, unit: was.unit, reps: was.reps, type: 'normal' as const, completed: true }] : []
      const now = bestSet([...old, ...today], lift.exercise.is_assisted)
      if (!now) continue
      best.set(key, now)
      const at = stationOf(lift.exercise.primary_muscle)
      if (counts && at && was && JSON.stringify(was) !== JSON.stringify(now)) {
        found.push({ key: `pr:${s.id}:${key}`, station: at, kind: 'pr', tier: null, exercise: lift.exercise.name, day: s.day })
      }
    }
  }
  return found
}

/** Every medal the training up to today is worth, earned already or not. */
export function medalsDue(record: StationRecord, today: string, rules = STATION_RULES): Award[] {
  const due: Award[] = []
  for (const { id } of STATIONS) {
    const days = stationDays(record, id, today, rules)
    for (const tier of rules.tiers) {
      const day = reachedOn(days, tier, today)
      if (day) due.push({ key: `medal:${id}:${tier.id}`, station: id, kind: 'medal', tier: tier.id, exercise: null, day })
    }
  }
  return due
}

/** Hand out everything earned by `now`. Safe to run any time, any number of times. */
export function settle(record: StationRecord, now: number, rules = STATION_RULES): StationRecord {
  const today = dayKey(now)
  const due = [...milestones(record, today, rules), ...medalsDue(record, today, rules)]
  const still = new Set(due.map((a) => a.key))
  const kept = rules.afterEdit === 'keep' ? record.awards : record.awards.filter((a) => still.has(a.key))
  const have = new Set(kept.map((a) => a.key))
  const added = due.filter((a) => !have.has(a.key))
  return added.length === 0 && kept.length === record.awards.length ? record : { ...record, awards: [...kept, ...added] }
}

/** Add a finished workout. Sending the same one again changes nothing. */
export function addSession(record: StationRecord, session: Session, now: number, rules = STATION_RULES): StationRecord {
  if (record.sessions.some((s) => s.id === session.id)) return record
  return settle({ ...record, sessions: [...record.sessions, session] }, now, rules)
}
export function removeSession(record: StationRecord, id: string, now: number, rules = STATION_RULES): StationRecord {
  return settle({ ...record, sessions: record.sessions.filter((s) => s.id !== id) }, now, rules)
}

export type DayStatus = 'trained' | 'rest' | null
/** What every logged day is. Training wins over a rest day logged earlier that day. Missed days are simply not here. */
export function dayStatuses(record: StationRecord, rules = STATION_RULES): Map<string, 'trained' | 'rest'> {
  const days = new Map<string, 'trained' | 'rest'>(record.rest.map((d) => [d, 'rest']))
  for (const s of record.sessions) if (credited(record, s, rules)) days.set(s.day, 'trained')
  return days
}

/** Rest can only be logged for today, and only when there was no training yet. */
export function logRest(record: StationRecord, now: number, rules = STATION_RULES): StationRecord {
  const today = dayKey(now)
  return dayStatuses(record, rules).has(today) ? record : { ...record, rest: [...record.rest, today] }
}
export function undoRest(record: StationRecord, day: string): StationRecord {
  return record.rest.includes(day) ? { ...record, rest: record.rest.filter((d) => d !== day) } : record
}

/** Days in a row with training or a logged rest day. Today only breaks it once it is over. */
export function dailyStreak(days: ReadonlyMap<string, unknown>, today: string): number {
  let day = days.has(today) ? today : addDays(today, -1)
  let n = 0
  while (days.has(day)) { n++; day = addDays(day, -1) }
  return n
}

export interface Rung extends Tier { earnedOn: string | null; haveDays: number; haveElapsed: number; opensOn: string | null }
export interface StationProgress {
  station: Station
  days: number
  firstDay: string | null
  rungs: Rung[]
  /** the best medal so far */
  top: Rung | null
  /** the next step, null when every medal is earned */
  next: Rung | null
  prs: Award[]
  tries: Award[]
}

export function progressAt(record: StationRecord, at: Station, today: string, rules = STATION_RULES): StationProgress {
  const days = stationDays(record, at.id, today, rules)
  const firstDay = days[0] ?? null
  const mine = record.awards.filter((a) => a.station === at.id)
  const elapsed = firstDay ? daysBetween(firstDay, today) : 0
  const rungs = rules.tiers.map((t) => ({
    ...t,
    earnedOn: mine.find((a) => a.kind === 'medal' && a.tier === t.id)?.day ?? null,
    haveDays: Math.min(days.length, t.days), haveElapsed: Math.min(elapsed, t.elapsed),
    opensOn: firstDay ? addDays(firstDay, t.elapsed) : null,
  }))
  const latest = (kind: Award['kind']) => mine.filter((a) => a.kind === kind).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0))
  return {
    station: at, days: days.length, firstDay, rungs,
    top: rungs.findLast((r) => r.earnedOn) ?? null,
    next: rungs.find((r) => !r.earnedOn) ?? null,
    prs: latest('pr'), tries: latest('new'),
  }
}
