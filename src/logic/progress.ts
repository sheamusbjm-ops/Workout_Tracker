import type { SetType, Unit } from '../db/types'
import { isWorkingSet } from './stats'

const LB_PER_KG = 2.2046226218

/** Convert for display/comparison only. Stored weights are never converted. */
export function convert(weight: number, from: Unit, to: Unit): number {
  if (from === to) return weight
  return from === 'kg' ? weight * LB_PER_KG : weight / LB_PER_KG
}

/** Epley estimated one-rep max. A single is its own 1RM. */
export function epley(weight: number, reps: number): number {
  if (reps <= 0) return 0
  return reps === 1 ? weight : weight * (1 + reps / 30)
}

export interface ProgressSet {
  weight: number | null
  unit: Unit
  reps: number | null
  type: SetType
  completed?: boolean
}

export interface ProgressSession {
  workoutId: number
  date: number
  variant: string | null
  sets: ProgressSet[]
}

export interface SessionPoint {
  workoutId: number
  date: number
  variant: string | null
  /** best Epley e1RM of the session, in the display unit */
  e1rm: number
  /** heaviest working set (ties: more reps) */
  topWeight: number
  topReps: number
}

/** Per-session e1RM and top set for loaded working sets. Sessions with no loaded working set are skipped. */
export function sessionPoints(sessions: readonly ProgressSession[], unit: Unit): SessionPoint[] {
  const out: SessionPoint[] = []
  for (const s of [...sessions].sort((a, b) => a.date - b.date)) {
    let e1rm = 0, topWeight = -1, topReps = 0
    for (const set of s.sets) {
      if (!isWorkingSet(set) || set.weight === null) continue
      const w = convert(set.weight, set.unit, unit)
      e1rm = Math.max(e1rm, epley(w, set.reps!))
      if (w > topWeight || (w === topWeight && set.reps! > topReps)) { topWeight = w; topReps = set.reps! }
    }
    if (topWeight < 0) continue
    out.push({ workoutId: s.workoutId, date: s.date, variant: s.variant, e1rm: round1(e1rm), topWeight: round1(topWeight), topReps })
  }
  return out
}

/** Best reps-only performance, for bodyweight exercises. */
export function bestReps(sessions: readonly ProgressSession[]): { date: number; reps: number }[] {
  return [...sessions].sort((a, b) => a.date - b.date).flatMap((s) => {
    const reps = Math.max(0, ...s.sets.filter(isWorkingSet).map((x) => x.reps ?? 0))
    return reps > 0 ? [{ date: s.date, reps }] : []
  })
}

export type PrKind = 'e1rm' | 'weight'
export interface PrEvent { kind: PrKind; date: number; workoutId: number; value: number; reps: number }

/** Every session that set a new best e1RM or a new heaviest weight, oldest first. */
export function prHistory(points: readonly SessionPoint[]): PrEvent[] {
  const events: PrEvent[] = []
  let bestE = 0, bestW = 0
  for (const p of points) {
    if (p.e1rm > bestE) { bestE = p.e1rm; events.push({ kind: 'e1rm', date: p.date, workoutId: p.workoutId, value: p.e1rm, reps: p.topReps }) }
    if (p.topWeight > bestW) { bestW = p.topWeight; events.push({ kind: 'weight', date: p.date, workoutId: p.workoutId, value: p.topWeight, reps: p.topReps }) }
  }
  return events
}

function round1(n: number) { return Math.round(n * 10) / 10 }
