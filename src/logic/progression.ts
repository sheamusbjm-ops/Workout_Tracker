import type { SetType, Unit } from '../db/types'
import { isWorkingSet } from './stats'

export interface HintSet { weight: number | null; unit: Unit; reps: number | null; type: SetType }

export interface ProgressionInput {
  lastSets: readonly HintSet[]
  repMin: number
  repMax: number
  isLower: boolean
  isAssisted: boolean
  increments: { upperLb: number; lowerLb: number; upperKg: number; lowerKg: number }
}

export type ProgressionHint =
  | { kind: 'increase'; from: number; to: number; unit: Unit; repTarget: number }
  | { kind: 'reps'; repTarget: number } // bodyweight: top of range, add reps or load
  | { kind: 'repeat'; weight: number | null; unit: Unit; repTarget: number }
  | { kind: 'none' }

/**
 * If every working set last time reached the top of the rep range, suggest the smallest weight increase
 * (default 5 lb upper / 10 lb lower) and dropping back to the bottom of the range. Otherwise repeat the weight
 * and aim for more reps. Assisted lifts progress by removing assistance.
 */
export function progressionHint(input: ProgressionInput): ProgressionHint {
  const working = input.lastSets.filter(isWorkingSet)
  if (working.length === 0) return { kind: 'none' }
  const allTop = working.every((s) => (s.reps ?? 0) >= input.repMax)
  const loaded = working.filter((s) => s.weight !== null)
  const unit = (loaded[0] ?? working[0]).unit
  if (loaded.length === 0) {
    return allTop ? { kind: 'reps', repTarget: input.repMax + 1 } : { kind: 'repeat', weight: null, unit, repTarget: input.repMax }
  }
  // Base the hint on the heaviest working weight (lightest assistance for assisted lifts).
  const weights = loaded.map((s) => s.weight!)
  const base = input.isAssisted ? Math.min(...weights) : Math.max(...weights)
  if (!allTop) return { kind: 'repeat', weight: base, unit, repTarget: input.repMax }
  const inc = unit === 'kg'
    ? (input.isLower ? input.increments.lowerKg : input.increments.upperKg)
    : (input.isLower ? input.increments.lowerLb : input.increments.upperLb)
  const to = Math.max(0, Math.round((base + (input.isAssisted ? -inc : inc)) * 1000) / 1000)
  return { kind: 'increase', from: base, to, unit, repTarget: input.repMin }
}
