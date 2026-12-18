import type { SetType } from '../db/types'

/** RPE choices, 6 to 10 in half steps. */
export const RPE_VALUES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10] as const

/** Plain-language meaning in reps in reserve (RIR = 10 - RPE). */
export function rpeMeaning(rpe: number): string {
  if (rpe >= 10) return 'Max effort, no reps left'
  const rir = 10 - rpe
  if (rpe <= 6) return '4+ reps left'
  return Number.isInteger(rir) ? `${rir} rep${rir === 1 ? '' : 's'} left` : `${Math.floor(rir)}–${Math.ceil(rir)} reps left`
}

export interface HighRepWarning {
  reps: number
  limit: number
  /** suggested weight for next time, or null for bodyweight sets */
  suggestedWeight: number | null
}

/**
 * Warn when a working set goes above the rep limit (default 12): the weight is too light,
 * so add the exercise's increment and aim for fewer reps. Warm-ups are never flagged.
 * For assisted lifts pass a negative increment (less assistance = harder).
 */
export function highRepWarning(
  set: { reps: number | null; weight: number | null; type: SetType },
  limit: number,
  increment: number,
): HighRepWarning | null {
  if (set.type === 'warmup' || set.reps === null || set.reps <= limit) return null
  return {
    reps: set.reps,
    limit,
    suggestedWeight: set.weight === null ? null : Math.max(0, Math.round((set.weight + increment) * 1000) / 1000),
  }
}
