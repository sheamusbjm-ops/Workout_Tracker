// Guess the PPL/UL day of a workout from its exercises' muscles, using the title only as a hint.
import { isWorkingSet, type StatSet } from '../stats'

export type DayGuess = 'Push' | 'Pull' | 'Legs' | 'Upper' | 'Lower'

const PUSH = new Set(['chest', 'front_delts', 'side_delts', 'triceps'])
const PULL = new Set(['lats', 'upper_back', 'traps', 'rear_delts', 'biceps', 'forearms'])
const LEGS = new Set(['quads', 'hamstrings', 'glutes', 'adductors', 'abductors', 'calves'])

export interface ClassifyExercise {
  primary: string | null
  secondary: string[]
  sets: StatSet[]
}

/** A day named in the title, if it names one clearly. Auto-names ("Evening workout 🏋️") return null. */
export function dayFromTitle(title: string): DayGuess | null {
  const t = title.toLowerCase()
  if (/\bpush\b/.test(t)) return 'Push'
  if (/\bpull\b/.test(t)) return 'Pull'
  if (/\bupper\b/.test(t)) return 'Upper'
  if (/\blower\b/.test(t)) return 'Lower'
  if (/\blegs?\b/.test(t)) return 'Legs'
  if (/chest\s*[/&+]\s*back|back\s*[/&+]\s*chest/.test(t)) return 'Upper'
  return null
}

export interface Classification {
  guess: DayGuess
  /** how the guess was made, for the review screen */
  reason: 'title' | 'muscles' | 'title+muscles'
  shares: { push: number; pull: number; legs: number }
}

/**
 * Score by working sets: primary muscle 1, secondary 0.5. Mostly legs → Legs (or Lower if the title says so);
 * mostly push or mostly pull → Push / Pull; a mix of both → Upper. A clear title wins unless the muscles
 * contradict it outright (e.g. a "Push" title on a leg session).
 */
export function classifyWorkout(title: string, exercises: readonly ClassifyExercise[]): Classification {
  let push = 0, pull = 0, legs = 0
  for (const ex of exercises) {
    const n = ex.sets.filter(isWorkingSet).length || ex.sets.length
    const add = (m: string, w: number) => {
      if (PUSH.has(m)) push += w * n
      else if (PULL.has(m)) pull += w * n
      else if (LEGS.has(m)) legs += w * n
    }
    if (ex.primary) add(ex.primary, 1)
    for (const s of ex.secondary) add(s, 0.5)
  }
  const total = push + pull + legs || 1
  const shares = { push: push / total, pull: pull / total, legs: legs / total }
  let byMuscle: DayGuess
  if (shares.legs >= 0.5) byMuscle = 'Legs'
  else if (shares.legs >= 0.3) byMuscle = 'Lower'
  else {
    const upper = push + pull || 1
    byMuscle = push / upper >= 0.7 ? 'Push' : pull / upper >= 0.7 ? 'Pull' : 'Upper'
  }
  const hint = dayFromTitle(title)
  if (!hint) return { guess: byMuscle, reason: 'muscles', shares }
  const legHint = hint === 'Legs' || hint === 'Lower'
  const legMuscle = byMuscle === 'Legs' || byMuscle === 'Lower'
  if (legHint !== legMuscle && push + pull + legs > 0) return { guess: byMuscle, reason: 'muscles', shares }
  return { guess: hint, reason: hint === byMuscle ? 'title+muscles' : 'title', shares }
}
