import type { SessionPoint } from './progress'

const DAY = 86_400_000
export const SPOTLIGHT_WINDOW = 42 * DAY

export interface Spotlight {
  exerciseId: number
  name: string
  /** the last six weeks on one machine, oldest first, at least three sessions */
  points: SessionPoint[]
  /** the latest top set against the first one shown */
  note: string
}

const round = (n: number) => Math.round(n * 10) / 10

/** The lift to open Progress with: the one that grew most in six weeks, or the one done most often when none grew. */
export function spotlight(lifts: readonly { id: number; name: string; points: readonly SessionPoint[] }[], now: number, unit: string): Spotlight | null {
  const ready = lifts.flatMap((l) => {
    const last = l.points.at(-1)
    // Weights on different machines or pulleys can't be compared.
    const points = l.points.filter((p) => p.date >= now - SPOTLIGHT_WINDOW && p.variant === last?.variant)
    return points.length >= 3 ? [{ ...l, points, growth: points.at(-1)!.e1rm / points[0].e1rm - 1 }] : []
  })
  const best = ready.sort((a, b) => Math.max(b.growth, 0) - Math.max(a.growth, 0) || b.points.length - a.points.length)[0]
  if (!best) return null
  return { exerciseId: best.id, name: best.name, points: best.points, note: change(best.points[0], best.points.at(-1)!, unit) }
}

function change(first: SessionPoint, last: SessionPoint, unit: string): string {
  const weight = round(last.topWeight - first.topWeight), reps = last.topReps - first.topReps
  const n = Math.abs(reps), repWord = n === 1 ? 'rep' : 'reps'
  if (weight > 0) {
    const weeks = Math.max(1, Math.round((last.date - first.date) / (7 * DAY)))
    return `Up ${weight} ${unit} in ${weeks} ${weeks === 1 ? 'week' : 'weeks'}`
  }
  if (weight < 0) return `${-weight} ${unit} lighter than your first session here`
  if (reps > 0) return `${n} more ${repWord} at the same weight`
  if (reps < 0) return `${n} fewer ${repWord} at the same weight`
  return 'Same weight and reps, holding steady'
}
