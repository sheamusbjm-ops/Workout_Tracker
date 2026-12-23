// Carries accepted coach changes into the next workout. Workouts copy the last session rather than the
// routine's targets, so without this an accepted change would never show up.
import type { SetType, Unit } from '../db/types'
import type { PrefilledExercise } from './prefill'
import { roundTo } from './coachData'
import { LIGHT_WEEK } from './coachChanges'

export interface Adjustment {
  workingSets?: number
  load?: { weight: number; unit: Unit; reps: number | null }
}

const isWork = (t: SetType) => t !== 'warmup'

/** Trim from the end, or repeat the last working set, until there are `count` working sets. Warm-ups stay. */
function resize<T extends { type: SetType }>(sets: readonly T[], count: number): T[] {
  const out = [...sets]
  const work = () => out.filter((s) => isWork(s.type)).length
  while (work() > Math.max(1, count)) out.splice(out.findLastIndex((s) => isWork(s.type)), 1)
  const model = out.findLast((s) => isWork(s.type))
  while (model && work() < count) out.push({ ...model, type: 'normal' })
  return out
}

export function adjustPlan(plan: readonly PrefilledExercise[], byExercise: ReadonlyMap<number, Adjustment>): PrefilledExercise[] {
  return plan.map((p) => {
    const a = byExercise.get(p.exercise_id)
    if (!a) return p
    let sets = a.workingSets === undefined ? p.sets : resize(p.sets, a.workingSets)
    const load = a.load
    if (load) {
      const loads = sets.filter((s) => isWork(s.type) && s.weight !== null && s.unit === load.unit).map((s) => s.weight!)
      const top = Math.max(...loads)
      // Only the top weight moves up; lighter back-off sets never end up above it.
      sets = sets.map((s) => (isWork(s.type) && s.weight !== null && s.unit === load.unit && (s.weight === top || s.weight > load.weight)
        ? { ...s, weight: load.weight, reps: load.reps ?? s.reps } : s))
    }
    return { ...p, sets }
  })
}

/** Light week: about 40% fewer working sets and 10% less weight. Assisted lifts and cardio keep their numbers. */
export function lightenPlan(
  plan: readonly PrefilledExercise[], keepLoad: ReadonlySet<number>, cardio: ReadonlySet<number>, steps: Record<Unit, number>,
): PrefilledExercise[] {
  return plan.map((p) => {
    if (cardio.has(p.exercise_id)) return p
    const work = p.sets.filter((s) => isWork(s.type)).length
    const sets = resize(p.sets, Math.max(1, Math.round(work * LIGHT_WEEK.sets)))
    if (keepLoad.has(p.exercise_id)) return { ...p, sets }
    return { ...p, sets: sets.map((s) => (isWork(s.type) && s.weight ? { ...s, weight: Math.max(steps[s.unit], roundTo(s.weight * LIGHT_WEEK.load, steps[s.unit])) } : s)) }
  })
}
