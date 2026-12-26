// Data model. Weights are stored exactly as entered, together with their unit,
// so plate and cable values like 22.5 or 42.5 lb never pick up conversion noise.

export type Unit = 'lb' | 'kg'
export type SetType = 'normal' | 'warmup' | 'drop' | 'failure'
export type Equipment =
  | 'barbell' | 'dumbbell' | 'cable' | 'machine' | 'smith'
  | 'bodyweight' | 'kettlebell' | 'band' | 'other'

export type Goal = 'muscle' | 'strength' | 'fat_loss' | 'recomp' | 'health'
export type Experience = 'beginner' | 'intermediate' | 'advanced'
export type ActivityLevel = 'sedentary' | 'light' | 'active' | 'very_active'
export type EquipmentAccess = 'full_gym' | 'home_gym' | 'dumbbells' | 'bodyweight'
export type DietStyle = 'anything' | 'vegetarian' | 'vegan' | 'pescatarian' | 'keto' | 'halal' | 'kosher'

/** What the coach knows about the person. null always means "not answered", never "none". */
export interface ProfileDetails {
  /** age when they answered; read it through currentAge(), which keeps it up to date */
  age: number | null
  /** epoch ms when `age` was entered */
  age_at: number | null
  email: string | null
  phone: string | null
  /** only for calorie formulas; null also covers "prefer not to say" */
  sex: 'male' | 'female' | null
  height_cm: number | null
  goal: Goal | null
  /** as entered, with its own unit so switching units later can't change its meaning */
  goal_weight: number | null
  goal_weight_unit: Unit | null
  experience: Experience | null
  /** days a week they plan to train, 1–7 */
  training_days: number | null
  /** how active they are outside training */
  activity: ActivityLevel | null
  equipment: EquipmentAccess | null
  /** body areas to work around; [] = asked, nothing to report */
  injuries: string[] | null
  injury_notes: string
  diet: DietStyle | null
  /** foods to avoid; [] = asked, none */
  allergies: string[] | null
  food_notes: string
  /** the player, this person's own character in My Gym; null = not created yet. Read it through readLook(). */
  player_look: Look | null
  /** Older versions let people design the coach. Never changed or drawn as SHEA now: kept as a starting point for the player. */
  coach_look: Look | null
  /** Older versions let people put equipment in storage. Not used now that every machine has its own place; kept as it is. */
  gym_room: Partial<Record<'front' | 'back', string | null>> | null
  /** epoch ms; null = the coach interview hasn't been finished */
  interview_done_at: number | null
  /** id of the interview question to resume at */
  interview_step: string | null
  /** epoch ms when they chose "finish later": the home screen shows a reminder card instead */
  interview_later_at: number | null
}

/** What a character looks like. The choices and their drawings are in src/logic/look.ts. */
export interface Look {
  build: 'lean' | 'jacked'
  face: 'strong' | 'soft'
  skin: 'tone1' | 'tone2' | 'tone3' | 'tone4' | 'tone5' | 'tone6'
  hair: 'short' | 'messy' | 'curly' | 'afro' | 'long' | 'braids' | 'bun' | 'bald'
  hair_color: 'black' | 'brown' | 'blond' | 'red' | 'gray' | 'pink'
  beard: 'none' | 'stubble' | 'mustache' | 'full'
  glasses: boolean
  /** the second row is only in the wardrobe, as part of an earned outfit */
  shirt: 'white' | 'black' | 'red' | 'blue' | 'purple' | 'gold' | 'green'
    | 'sky' | 'crimson' | 'orange' | 'navy' | 'ash' | 'onyx'
  /** headband and shoes of the moving player */
  band: 'red' | 'blue' | 'black' | 'white' | 'gold'
}

/** The app's one user. Bodyweight is not here: it lives in body_weights, one entry per day. */
export interface Profile extends ProfileDetails {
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
  /** Set for imported workouts; re-imports skip existing keys. Missing on workouts made in the app: see the hooks in db.ts. */
  source_key?: string | null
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
  /** set when imported; a weight typed in by hand has none */
  source?: 'apple_health'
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

// ── Nutrition ──────────────────────────────────────────────

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack'

export interface Macros {
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
}

export interface Serving {
  label: string
  /** null = weight unknown (typed in by hand per serving) */
  grams: number | null
}

/** A food the user typed in, or saved from an online lookup. Built-in foods live in logic/commonFoods. */
export interface Food extends Macros {
  id: number
  name: string
  /** lowercased name + brand, used for search */
  name_key: string
  brand: string
  /** macros are for this many grams; null = for one of servings[0] */
  base_grams: number | null
  servings: Serving[]
  barcode: string | null
  source: 'custom' | 'off'
  /** hidden from search, kept so nothing breaks */
  archived: boolean
  created_at: number
}

/** One logged item. Macros are a snapshot, so editing a food never rewrites past days. */
export interface FoodEntry extends Macros {
  id: number
  profile_id: number
  /** local calendar day, YYYY-MM-DD */
  day: string
  meal: Meal
  /** 'common:<id>' or 'usda:<name>' built-in, 'food:<id>' own or saved, null = quick calories */
  food_ref: string | null
  name: string
  quantity: number
  serving_label: string
  logged_at: number
}

/** Daily target, in force from `from_day` until a newer one. */
export interface NutritionTarget {
  id: number
  profile_id: number
  from_day: string
  /** auto = worked out from the profile, manual = typed in, off = just log, no calorie target */
  mode: 'auto' | 'manual' | 'off'
  kcal: number | null
  protein_g: number | null
  carbs_g: number | null
  fat_g: number | null
  /** SHEA worked it out with weights imported from Apple Health, so it never goes to AI chat */
  from_import?: boolean
}

// ---- Coach (Dexie v6) ----

/** One edit the coach can offer. Nothing is applied until the user accepts it. */
export type RoutineChange =
  /** working sets of one lift on one day */
  | { kind: 'sets'; rowId: number; dayId: number; exerciseId: number; from: number; to: number }
  /** starting weight the next time this lift comes up on this day */
  | { kind: 'load'; dayId: number; exerciseId: number; from: number; to: number; unit: Unit; reps: number | null }
  | { kind: 'swap'; rowId: number; dayId: number; exerciseId: number; toExerciseId: number }
  | { kind: 'add'; dayId: number; exerciseId: number; sets: number; repMin: number; repMax: number }
  /** a week of fewer sets and lighter weights; `from` and `until` are stamped on accept */
  | { kind: 'light-week'; days: number; from: number | null; until: number | null }
  /** a new daily food target; `mode` is the old target's, for undo */
  | { kind: 'food'; from: TargetNumbers; to: TargetNumbers; mode: 'auto' | 'manual'; imported: boolean }
  | PlanChange
  /** an adjustment to the running plan, each with the value it had, so it can be undone */
  | { kind: 'plan-edit'; planId: number; light?: { from: number[]; to: number[] }; perWeek?: { from: number; to: number } }

export type TargetNumbers = Record<keyof Macros, number | null>

/** A training plan of several weeks. It is one accepted change, so it needs no table of its own. */
export interface PlanChange {
  kind: 'plan'
  goal: Goal
  weeks: number
  /** workouts a week it is built around */
  perWeek: number
  /** planned light weeks, counted from 1 */
  light: number[]
  /** muscles that get extra work */
  focus: string[]
  /** one more working set of a lift, from the start of `week` */
  adds: { rowId: number; dayId: number; exerciseId: number; muscle: string; week: number; from: number; to: number }[]
  /** rep ranges changed in the routine while the plan runs */
  ranges: { rowId: number; exerciseId: number; from: [number, number]; to: [number, number] }[]
  /** local midnight of the day it starts, and the instant it ends; stamped on accept */
  from: number | null
  until: number | null
}

export interface ChangeProposal {
  /** same subject = same key, so a skipped idea isn't repeated straight away */
  key: string
  title: string
  /** why, with the numbers it came from */
  reason: string
  change: RoutineChange
}

export interface CoachChange extends ChangeProposal {
  id: number
  profile_id: number
  source: 'week' | 'chat'
  /** Monday of the week it came from; null for chat */
  week_start: number | null
  status: 'proposed' | 'accepted' | 'skipped' | 'undone'
  created_at: number
  decided_at: number | null
  /** split_day_exercises row created by an accepted `add`, so it can be undone */
  added_row_id: number | null
}

export interface CoachLink { label: string; href: string }

export interface CoachMessage {
  id: number
  profile_id: number
  role: 'user' | 'coach'
  text: string
  created_at: number
  /** coach messages only */
  links: CoachLink[]
  chips: string[]
  change_id: number | null
  /** what the reply was about, so "why?" and "what about squats?" work */
  topic: string | null
  /** id of the engine that wrote it */
  engine: string | null
  /** what SHEA started remembering from the message this answers */
  noted?: string[]
}

/** Remembers which weekly summaries have been opened. */
export interface CoachWeek {
  id: number
  profile_id: number
  week_start: number
  opened_at: number
}

// ---- Imported health data (Dexie v7) ----

/** One day of numbers from Apple Health. null = no data that day. */
export interface HealthDayRow {
  id: number
  profile_id: number
  /** local YYYY-MM-DD; for sleep, the day you woke up */
  day: string
  steps: number | null
  sleep_min: number | null
  resting_hr: number | null
}

// ---- My Gym (Dexie v8) ----

/** One line of the My Gym list: coins earned, equipment unlocked or an upgrade paid for. Lines are only ever added. */
export interface GymEntry {
  id: number
  profile_id: number
  /** what the line is for; storage allows each one once per person */
  key: string
  kind: 'workout' | 'unlock' | 'upgrade' | 'badge' | 'medal' | 'rest'
  /** coins: above zero earned, below zero spent */
  amount: number
  item: string | null
  level: number | null
  workout_id: number | null
  created_at: number
  /** the local day a medal was reached, or a rest day */
  day?: string
}
