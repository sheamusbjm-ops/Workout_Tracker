// Test data for the coach. `snap` builds a snapshot from a short list of sessions.
import type { CoachExercise, CoachSet, CoachSnapshot, CoachWorkout } from './coachData'

export const NOW = new Date(2026, 11, 23, 12).getTime() // a Wednesday
export const daysAgo = (n: number) => { const d = new Date(NOW); d.setDate(d.getDate() - n); return d.getTime() }

const ex = (id: number, name: string, primary: string, secondary: string[] = [], o: Partial<CoachExercise> = {}): CoachExercise => ({
  id, name, primary, secondary, equipment: 'barbell', isLower: false, isAssisted: false, isCardio: false, formNotes: null, ...o,
})
export const BENCH = 1, ROW = 2, SQUAT = 3, CABLE = 4, DB_BENCH = 5, FLY = 6, ASSISTED = 7
const EXERCISES = [
  ex(BENCH, 'Bench Press (Barbell)', 'chest', ['triceps', 'front_delts']),
  ex(ROW, 'Bent Over Row (Barbell)', 'upper_back', ['lats', 'biceps']),
  ex(SQUAT, 'Squat (Barbell)', 'quads', ['glutes'], { isLower: true }),
  ex(CABLE, 'Lateral Raise (Cable)', 'side_delts', [], { equipment: 'cable' }),
  ex(DB_BENCH, 'Bench Press (Dumbbell)', 'chest', ['triceps', 'front_delts'], { equipment: 'dumbbell' }),
  ex(FLY, 'Chest Fly (Machine)', 'chest', [], { equipment: 'machine' }),
  ex(ASSISTED, 'Pull Up (Assisted)', 'lats', ['biceps'], { equipment: 'machine', isAssisted: true }),
]
export const sets = (n: number, weight: number | null, reps: number): CoachSet[] =>
  Array.from({ length: n }, () => ({ weight, unit: 'lb', reps, type: 'normal', completed: true, rpe: null }))

/** [days ago, exercise, sets, weight, reps] */
export type Log = [number, number, number, number | null, number]

export function snap(log: Log[], o: Partial<CoachSnapshot> = {}): CoachSnapshot {
  const workouts = new Map<number, CoachWorkout>()
  const sessions = new Map<number, CoachSnapshot['sessions'] extends ReadonlyMap<number, infer V> ? V[number][] : never>()
  for (const [ago, id, n, w, r] of [...log].sort((a, b) => b[0] - a[0])) {
    const date = daysAgo(ago)
    workouts.set(ago, { id: ago, date, endedAt: date + 3600_000, title: 'Push', splitDayId: 10 })
    sessions.set(id, [...(sessions.get(id) ?? []), { workoutId: ago, date, splitDayId: 10, variant: null, sets: sets(n, w, r) }])
  }
  const day = [BENCH, ROW, SQUAT, CABLE]
  return {
    now: NOW,
    profile: { name: 'Sam', unit: 'lb', age: 30, goal: 'muscle', experience: null, training_days: null, equipment: null, injuries: null, diet: null, allergies: null },
    secondaryWeight: 0.5, increments: { upperLb: 5, lowerLb: 10, upperKg: 2.5, lowerKg: 5 }, steps: { lb: 5, kg: 2.5 },
    workouts: [...workouts.values()].sort((a, b) => a.date - b.date), exercises: new Map(EXERCISES.map((e) => [e.id, e])), sessions,
    routine: [{ id: 10, label: 'Push', rows: day.map((exerciseId, i) => ({ rowId: 100 + i, exerciseId, sets: 3, repMin: 6, repMax: 10 })) }],
    nextDayId: 10, reviews: [], bodyweights: [], nutrition: [], lightWeeks: [], ...o,
  }
}

export const review = (ago: number, o: Partial<CoachSnapshot['reviews'][number]> = {}): CoachSnapshot['reviews'][number] => ({
  workout_id: ago, profile_id: 1, created_at: daysAgo(ago), started_at: daysAgo(ago), effort: null, energy: null, sleep: null, fuel: null,
  protein: null, crowd: null, pain: null, lift_feel: {}, notes: '', ...o,
})
