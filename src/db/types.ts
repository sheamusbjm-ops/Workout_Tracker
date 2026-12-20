// Data model. Weights are stored exactly as entered, together with their unit,
// so plate and cable values like 22.5 or 42.5 lb never pick up conversion noise.

export type Unit = 'lb' | 'kg'
export type SetType = 'normal' | 'warmup' | 'drop' | 'failure'
export type Equipment =
  | 'barbell' | 'dumbbell' | 'cable' | 'machine' | 'smith'
  | 'bodyweight' | 'kettlebell' | 'band' | 'other'

export interface Profile {
  id: number
  name: string
  unit: Unit
  split_id: number | null
}

export interface Exercise {
  id: number
  name: string
  /** lowercased, trimmed name used for matching (display name keeps its case) */
  name_key: string
  primary_muscle: string
  secondary_muscles: string[]
  equipment: Equipment
  is_custom: boolean
  /** weight field means assistance, never load (e.g. assisted pull up) */
  is_assisted: boolean
  /** lower-body lift, for progression increments */
  is_lower: boolean
  /** seconds; null = use the app default */
  rest_seconds: number | null
  /** coaching cues shown during a session (beginner program) */
  form_notes?: string
  /** cardio/mobility: sets log time (and distance), not weight × reps */
  cardio?: 'distance' | 'time'
}

export interface Split {
  id: number
  name: string
}

export interface SplitDay {
  id: number
  split_id: number
  position: number
  label: string
}

export interface SplitDayExercise {
  id: number
  split_day_id: number
  exercise_id: number
  position: number
  target_sets: number
  rep_min: number
  rep_max: number
}

export interface Workout {
  id: number
  profile_id: number
  split_day_id: number | null
  /** epoch ms */
  started_at: number
  ended_at: number | null
  notes: string
  title: string
  /** set for imported workouts; re-imports skip existing keys */
  source_key: string | null
}

export interface WorkoutExercise {
  id: number
  workout_id: number
  exercise_id: number
  position: number
  notes: string
  /** machine / variant tag, e.g. "Life Fitness cable" — cable weights aren't comparable across machines */
  variant: string | null
  superset_id: number | null
}

export interface WorkoutSet {
  id: number
  workout_exercise_id: number
  set_index: number
  /** as entered; null = bodyweight */
  weight: number | null
  unit: Unit
  reps: number | null
  type: SetType
  completed: boolean
  rpe: number | null
  distance: number | null
  duration_seconds: number | null
}

export interface Setting {
  key: string
  value: unknown
}

export interface BodyWeight {
  id: number
  profile_id: number
  /** local midnight of the day, epoch ms (one entry per day) */
  date: number
  weight: number
  unit: Unit
  fat_percent: number | null
}

export type LiftFeel = 'easy' | 'solid' | 'grind' | 'pain'

/** Post-workout check-in. Every answer is optional. Feeds the built-in coach. */
export interface WorkoutReview {
  workout_id: number
  profile_id: number
  created_at: number
  /** session effort, 1–10 */
  effort: number | null
  /** 1 = drained … 5 = great */
  energy: number | null
  sleep: 'lt5' | '5-6' | '7-8' | '9+' | null
  fuel: 'meal' | 'snack' | 'fasted' | null
  protein: 'yes' | 'no' | 'unsure' | null
  crowd: 'empty' | 'some' | 'packed' | null
  pain: 'none' | 'minor' | 'yes' | null
  /** exercise id → how it felt */
  lift_feel: Record<number, LiftFeel>
  notes: string
}
