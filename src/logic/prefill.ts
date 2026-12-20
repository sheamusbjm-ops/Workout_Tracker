import type { SetType, Unit } from '../db/types'

export interface PlannedExercise {
  exercise_id: number
  target_sets: number
}

export interface PastSet {
  weight: number | null
  unit: Unit
  reps: number | null
  type: SetType
  distance?: number | null
  duration_seconds?: number | null
}

export interface PastExercise {
  sets: PastSet[]
  variant: string | null
}

export interface PrefilledExercise {
  exercise_id: number
  variant: string | null
  sets: PastSet[]
}

/**
 * Build a new session from the day's plan, copying every set from the last time each exercise was done
 * (number of sets, weight, reps and set type). Exercises never done before get `target_sets` empty sets.
 */
export function buildSessionPlan(
  plan: readonly PlannedExercise[],
  last: ReadonlyMap<number, PastExercise>,
  unit: Unit,
): PrefilledExercise[] {
  return plan.map((p) => {
    const prev = last.get(p.exercise_id)
    if (prev && prev.sets.length > 0) {
      return { exercise_id: p.exercise_id, variant: prev.variant, sets: prev.sets.map((s) => ({ ...s })) }
    }
    return {
      exercise_id: p.exercise_id,
      variant: null,
      sets: Array.from({ length: Math.max(1, p.target_sets) }, () => ({ weight: null, unit, reps: null, type: 'normal' as const })),
    }
  })
}

/** Add `delta` to a weight without picking up floating-point noise (22.5 + 5 = 27.5, never 27.500000001). */
export function stepWeight(weight: number | null, delta: number): number {
  const next = Math.round(((weight ?? 0) + delta) * 1000) / 1000
  return Math.max(0, next)
}

const SET_TYPE_CYCLE: SetType[] = ['normal', 'warmup', 'drop', 'failure']
export function nextSetType(t: SetType): SetType {
  return SET_TYPE_CYCLE[(SET_TYPE_CYCLE.indexOf(t) + 1) % SET_TYPE_CYCLE.length]
}

/** Values for a newly added set: a copy of the previous set in the exercise, or blank. */
export function newSetFrom(prev: PastSet | undefined, unit: Unit): PastSet {
  return prev
    ? {
      weight: prev.weight, unit: prev.unit, reps: prev.reps, type: prev.type === 'warmup' ? 'normal' : prev.type,
      distance: prev.distance ?? null, duration_seconds: prev.duration_seconds ?? null,
    }
    : { weight: null, unit, reps: null, type: 'normal' }
}
