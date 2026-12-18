import type { SetType } from '../db/types'

export interface StatSet {
  weight: number | null
  reps: number | null
  type: SetType
  completed?: boolean
}

/** Sets that count for volume and PRs: completed, not warm-ups, and at least one rep. */
export function isWorkingSet(s: StatSet): boolean {
  return s.completed !== false && s.type !== 'warmup' && (s.reps ?? 0) > 0
}

export interface WorkoutSummary {
  workingSets: number
  /** sum of weight × reps over working sets with load (bodyweight and assisted sets add nothing) */
  volume: number
}

export function summarize(sets: readonly StatSet[], assisted: (s: StatSet) => boolean = () => false): WorkoutSummary {
  let workingSets = 0
  let volume = 0
  for (const s of sets) {
    if (!isWorkingSet(s)) continue
    workingSets++
    if (s.weight !== null && !assisted(s)) volume += s.weight * (s.reps ?? 0)
  }
  return { workingSets, volume: Math.round(volume * 100) / 100 }
}
