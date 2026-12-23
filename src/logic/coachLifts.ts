// Reads lifts the way the coach needs them: comparable sessions, best sets, stalls and drops.
import type { Unit } from '../db/types'
import {
  addWeeks, DAY_MS, inLightWeek, type CoachExercise, type CoachSession, type CoachSet, type CoachSnapshot, type RoutineRow,
} from './coachData'
import { convert, epley } from './progress'
import { isWorkingSet } from './stats'
import { weekStart } from './volume'

export interface LiftPoint {
  date: number
  /** estimated one-rep max in the profile's unit */
  e1rm: number
  /** the set it came from, as entered */
  weight: number
  unit: Unit
  reps: number
}

/**
 * Sessions of a lift that can fairly be compared by weight. Assisted lifts and cardio never are.
 * Cable stacks differ between machines, so cable lifts count only when the machine is tagged, against the same tag.
 */
export function comparableSessions(ex: CoachExercise, sessions: readonly CoachSession[]): readonly CoachSession[] {
  if (ex.isAssisted || ex.isCardio) return []
  if (ex.equipment !== 'cable') return sessions
  const tag = sessions.at(-1)?.variant ?? null
  return tag === null ? [] : sessions.filter((s) => s.variant === tag)
}

/** Best set of each comparable session up to `until`, oldest first. Light weeks are left out. */
export function liftPoints(s: CoachSnapshot, exerciseId: number, until = Infinity): LiftPoint[] {
  const ex = s.exercises.get(exerciseId)
  if (!ex) return []
  const past = (s.sessions.get(exerciseId) ?? []).filter((x) => x.date < until && !inLightWeek(s, x.date))
  return comparableSessions(ex, past).flatMap((session) => {
    let best: LiftPoint | null = null
    for (const set of session.sets) {
      if (!isWorkingSet(set) || set.weight === null || set.weight <= 0) continue
      const e1rm = epley(convert(set.weight, set.unit, s.profile.unit), set.reps!)
      if (!best || e1rm > best.e1rm) best = { date: session.date, e1rm, weight: set.weight, unit: set.unit, reps: set.reps! }
    }
    return best ? [best] : []
  })
}

const maxE = (ps: readonly LiftPoint[]) => Math.max(0, ...ps.map((p) => p.e1rm))

/** The best set in [from, to) if it beat everything before it. Needs two earlier sessions to beat. */
export function newBest(points: readonly LiftPoint[], from: number, to: number): LiftPoint | null {
  const before = points.filter((p) => p.date < from)
  const during = points.filter((p) => p.date >= from && p.date < to)
  if (before.length < 2 || during.length === 0) return null
  const top = during.reduce((a, b) => (b.e1rm > a.e1rm ? b : a))
  return top.e1rm > maxE(before) * 1.001 ? top : null
}

/** How far (0–1) this week's best sits below the best of the six weeks before it, if that is 5% or more. */
export function dropOff(points: readonly LiftPoint[], from: number, to: number): number | null {
  const before = points.filter((p) => p.date >= addWeeks(from, -6) && p.date < from)
  const during = points.filter((p) => p.date >= from && p.date < to)
  if (before.length < 3 || during.length === 0) return null
  const drop = 1 - maxE(during) / maxE(before)
  return drop >= 0.05 ? drop : null
}

export interface Stall { sessions: number; weeks: number; last: LiftPoint }

/** No new best in the last three sessions, over at least five sessions and three weeks. */
export function stall(points: readonly LiftPoint[], until: number): Stall | null {
  const recent = points.filter((p) => p.date >= until - 56 * DAY_MS && p.date < until)
  if (recent.length < 5) return null
  const last = recent[recent.length - 1]
  if (last.date < until - 14 * DAY_MS || last.date - recent[0].date < 21 * DAY_MS) return null
  const earlier = recent.slice(0, -3)
  if (maxE(recent.slice(-3)) > maxE(earlier) * 1.005) return null
  const peak = earlier.reduce((a, b) => (b.e1rm >= a.e1rm ? b : a))
  return {
    sessions: recent.filter((p) => p.date > peak.date).length,
    weeks: Math.max(1, Math.round((last.date - peak.date) / (7 * DAY_MS))),
    last,
  }
}

export function workingSets(session: CoachSession): CoachSet[] {
  return session.sets.filter(isWorkingSet)
}

/** The session the next workout would be pre-filled from: the last one on that day, else the last anywhere. */
export function lastSessionFor(s: CoachSnapshot, exerciseId: number, dayId: number | null, until = Infinity): CoachSession | null {
  const all = (s.sessions.get(exerciseId) ?? []).filter((x) => x.date < until)
  const normal = all.filter((x) => !inLightWeek(s, x.date))
  const pool = normal.length > 0 ? normal : all
  return pool.filter((x) => x.splitDayId === dayId && dayId !== null).at(-1) ?? pool.at(-1) ?? null
}

/** Working sets this routine slot really gets: what was logged last, or the target if it hasn't been done. */
export function currentSets(s: CoachSnapshot, dayId: number, row: RoutineRow): number {
  const last = lastSessionFor(s, row.exerciseId, dayId)
  return last ? workingSets(last).length || row.sets : row.sets
}

/** Weighted hard sets per muscle for each of the `weeks` weeks ending with `week`, oldest first. */
export function muscleWeeks(s: CoachSnapshot, week: number, weeks: number): Map<string, number[]> {
  const starts = Array.from({ length: weeks }, (_, i) => addWeeks(week, i - weeks + 1))
  const out = new Map<string, number[]>()
  for (const [id, sessions] of s.sessions) {
    const ex = s.exercises.get(id)
    if (!ex?.primary || ex.isCardio) continue
    for (const session of sessions) {
      const i = starts.indexOf(weekStart(session.date))
      if (i < 0) continue
      const n = workingSets(session).length
      if (n === 0) continue
      const add = (m: string, v: number) => {
        let row = out.get(m)
        if (!row) out.set(m, (row = Array<number>(weeks).fill(0)))
        row[i] += v
      }
      add(ex.primary, n)
      for (const m of ex.secondary) if (m !== ex.primary) add(m, n * s.secondaryWeight)
    }
  }
  return out
}

/** Finished workouts in each of the `weeks` weeks ending with `week`, oldest first. */
export function workoutsPerWeek(s: CoachSnapshot, week: number, weeks: number): number[] {
  return Array.from({ length: weeks }, (_, i) => {
    const from = addWeeks(week, i - weeks + 1), to = addWeeks(from, 1)
    return s.workouts.filter((w) => w.date >= from && w.date < to).length
  })
}

const FITS: Record<NonNullable<CoachSnapshot['profile']['equipment']>, readonly string[] | null> = {
  full_gym: null,
  home_gym: ['barbell', 'dumbbell', 'bodyweight', 'band', 'kettlebell'],
  dumbbells: ['dumbbell', 'bodyweight', 'band'],
  bodyweight: ['bodyweight', 'band'],
}

const STYLES = ['incline', 'decline', 'overhead', 'single', 'close grip', 'wide', 'behind']
const different = (a: readonly string[], b: readonly string[]) => a.filter((x) => !b.includes(x)).length + b.filter((x) => !a.includes(x)).length

/**
 * Lifts that train the same main muscle, best match first: similar helper muscles, then different
 * equipment (a real change for a sore joint or a busy rack), then ones already in the log.
 */
export function alternatives(s: CoachSnapshot, exerciseId: number, exclude: ReadonlySet<number> = new Set()): CoachExercise[] {
  const from = s.exercises.get(exerciseId)
  if (!from?.primary) return []
  const allowed = s.profile.equipment ? FITS[s.profile.equipment] : null
  // Incline for flat, or one arm for two, is a bigger change than another piece of equipment.
  const style = (e: CoachExercise) => STYLES.filter((w) => e.name.toLowerCase().includes(w))
  const score = (e: CoachExercise) => {
    const shared = e.secondary.filter((m) => from.secondary.includes(m)).length
    const extra = e.secondary.length + from.secondary.length - 2 * shared
    return 3 * shared - 2 * extra + (e.equipment !== from.equipment ? 3 : 0) - 4 * different(style(e), style(from)) + Math.min(3, s.sessions.get(e.id)?.length ?? 0)
  }
  return [...s.exercises.values()]
    .filter((e) => e.id !== exerciseId && e.primary === from.primary && !e.isCardio && !e.isAssisted && !exclude.has(e.id)
      && (!allowed || allowed.includes(e.equipment)))
    .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name))
}
