// Previous vs. Current for one exercise. Only real, comparable numbers: anything else stays empty.
import type { Unit } from '../db/types'
import type { PastSet } from './prefill'
import { toKg } from './profile'
import { isWorkingSet } from './stats'

export type ResultSet = PastSet & { completed?: boolean }

/** One line that stands for a whole exercise. */
export type Result =
  | { kind: 'lift'; weight: number | null; unit: Unit; reps: number }
  | { kind: 'cardio'; seconds: number; distance: number | null; unit: Unit }

/** Heaviest working set, most reps on a tie. On assisted lifts less assistance is heavier. Warm-ups never count. */
export function bestSet(sets: readonly ResultSet[], assisted = false): Result | null {
  let best: ResultSet | null = null
  // Same unit: compare the numbers as typed. Mixed: 60 kg is more than 100 lb.
  const mixed = new Set(sets.filter((s) => s.weight !== null).map((s) => s.unit)).size > 1
  const load = (s: ResultSet) => {
    const w = s.weight === null ? 0 : mixed ? toKg(s.weight, s.unit) : s.weight
    return assisted ? -w : w
  }
  for (const s of sets) {
    if (!isWorkingSet(s)) continue
    if (!best || load(s) > load(best) || (load(s) === load(best) && s.reps! > best.reps!)) best = s
  }
  return best && { kind: 'lift', weight: best.weight, unit: best.unit, reps: best.reps! }
}

/** Total time and distance of a cardio or mobility exercise. */
export function cardioTotal(sets: readonly ResultSet[]): Result | null {
  const done = sets.filter((s) => s.completed !== false && s.type !== 'warmup' && (s.duration_seconds ?? 0) > 0)
  if (done.length === 0) return null
  const distances = done.filter((s) => s.distance != null).map((s) => s.distance!)
  return {
    kind: 'cardio', unit: done[0].unit,
    seconds: done.reduce((n, s) => n + s.duration_seconds!, 0),
    // A total with a missing leg would look shorter than it was.
    distance: distances.length === done.length ? Math.round(distances.reduce((a, b) => a + b, 0) * 1000) / 1000 : null,
  }
}

export function resultOf(sets: readonly ResultSet[], exercise: { cardio?: string | null; is_assisted?: boolean } | undefined): Result | null {
  return exercise?.cardio ? cardioTotal(sets) : bestSet(sets, exercise?.is_assisted)
}

export type Comparison =
  | { kind: 'first' }
  /** it was done before, but nothing from then can stand for it, such as warm-ups only */
  | { kind: 'unknown' }
  /** there is an earlier result, but on another machine or in another unit */
  | { kind: 'different'; why: 'machine' | 'unit' | 'load' }
  | { kind: 'same' }
  | { kind: 'weight' | 'reps' | 'seconds'; delta: number }

export function compareResults(
  prev: Result | null, now: Result | null, prevVariant: string | null = null, variant: string | null = null, doneBefore = prev !== null,
): Comparison {
  if (!prev || !now || prev.kind !== now.kind) return { kind: doneBefore ? 'unknown' : 'first' }
  if ((prevVariant ?? '') !== (variant ?? '')) return { kind: 'different', why: 'machine' }
  if (prev.kind === 'cardio' && now.kind === 'cardio') {
    return prev.seconds === now.seconds ? { kind: 'same' } : { kind: 'seconds', delta: now.seconds - prev.seconds }
  }
  if (prev.kind !== 'lift' || now.kind !== 'lift') return { kind: 'unknown' }
  if ((prev.weight === null) !== (now.weight === null)) return { kind: 'different', why: 'load' }
  if (prev.weight !== null && prev.unit !== now.unit) return { kind: 'different', why: 'unit' }
  if (prev.weight !== now.weight) return { kind: 'weight', delta: Math.round((now.weight! - prev.weight!) * 1000) / 1000 }
  return prev.reps === now.reps ? { kind: 'same' } : { kind: 'reps', delta: now.reps - prev.reps }
}
