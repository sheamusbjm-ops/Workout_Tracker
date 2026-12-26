// What the coach knows. Built once from the database (src/db/coachData.ts) and handed to pure logic.
import type { Equipment, PlanChange, Profile, SetType, Unit, WorkoutReview } from '../db/types'
import { weekStart } from './volume'

import type { HealthNumbers } from './health'

export const DAY_MS = 86_400_000

export interface CoachSet {
  weight: number | null
  unit: Unit
  reps: number | null
  type: SetType
  completed: boolean
  rpe: number | null
}

export interface CoachSession {
  workoutId: number
  date: number
  splitDayId: number | null
  variant: string | null
  sets: CoachSet[]
}

export interface CoachExercise {
  id: number
  name: string
  primary: string
  secondary: readonly string[]
  equipment: Equipment
  isLower: boolean
  isAssisted: boolean
  isCardio: boolean
  formNotes: string | null
}

export interface CoachWorkout {
  id: number
  date: number
  endedAt: number
  title: string
  splitDayId: number | null
}

export interface RoutineRow {
  rowId: number
  exerciseId: number
  sets: number
  repMin: number
  repMax: number
}
export interface RoutineDay { id: number; label: string; rows: RoutineRow[] }

/** The profile answers the coach uses. null = not answered. Contact details and notes are left out on purpose. */
export type CoachProfile = Pick<Profile, 'name' | 'unit' | 'age' | 'goal' | 'experience' | 'training_days' | 'equipment' | 'injuries' | 'diet' | 'allergies'>

export interface CoachMacros { kcal: number; protein_g: number; carbs_g: number; fat_g: number }
export interface CoachNutritionDay {
  /** local YYYY-MM-DD */
  day: string
  totals: CoachMacros
  target: { kcal: number | null; protein_g: number | null; carbs_g?: number | null; fat_g?: number | null; mode?: string; from_import?: boolean } | null
  entry_count: number
  /** too little logged to read anything into */
  looks_partial: boolean
}

/** What the food target check needs, worked out on the phone. Height and sex themselves are left out. */
export interface FoodLimits {
  /** lowest calorie target to offer: resting energy or the app's floor, whichever is higher; null = height or weight missing */
  floor: number | null
  /** light for their height, so never suggest eating less */
  light: boolean
  /** they mentioned trouble with eating, or a pregnancy: no food numbers from SHEA */
  careful: boolean
}

export interface CoachSnapshot {
  now: number
  profile: CoachProfile
  secondaryWeight: number
  increments: { upperLb: number; lowerLb: number; upperKg: number; lowerKg: number }
  steps: { lb: number; kg: number }
  /** finished workouts, oldest first */
  workouts: readonly CoachWorkout[]
  exercises: ReadonlyMap<number, CoachExercise>
  /** exercise id → sessions, oldest first */
  sessions: ReadonlyMap<number, readonly CoachSession[]>
  routine: readonly RoutineDay[]
  nextDayId: number | null
  /** newest first */
  reviews: readonly (WorkoutReview & { started_at: number })[]
  /** oldest first */
  bodyweights: readonly { date: number; weight: number; unit: Unit; imported?: boolean }[]
  /** one row per day, empty days included */
  nutrition: readonly CoachNutritionDay[]
  /** for the food target check; missing = can't check here */
  food?: FoodLimits | null
  /** imported from Apple Health, last 60 days */
  health: readonly HealthNumbers[]
  /** set by chatSnapshot when there was imported data to leave out */
  healthLeftOut?: boolean
  /** light weeks the user accepted; their numbers never count as a loss of strength */
  lightWeeks: readonly { from: number; to: number }[]
  /** the plan that is running, or the last one that ran to its end */
  plan?: CoachPlan | null
  /** things they told SHEA about their training life, oldest first */
  memory?: readonly string[]
  /** true = they agreed to send those with AI chat */
  shareMemory?: boolean
}

/** An accepted plan: its dates are always set. */
export type CoachPlan = PlanChange & { id: number; from: number; until: number }

/**
 * The snapshot for chat, where answers can be sent to the AI. Leaves out everything imported from Apple Health,
 * including food targets worked out from an imported weight. The weekly summary page keeps using the full snapshot.
 */
export function chatSnapshot(s: CoachSnapshot): CoachSnapshot {
  const imported = s.bodyweights.some((b) => b.imported)
  return {
    ...s, health: [], bodyweights: s.bodyweights.filter((b) => !b.imported),
    healthLeftOut: s.healthLeftOut || imported || s.health.length > 0,
    nutrition: s.nutrition.map((d) => (d.target?.from_import || (imported && d.target?.mode === 'auto') ? { ...d, target: null } : d)),
    // The floor comes from the latest weight, which may be an imported one.
    food: imported && !s.food?.careful ? null : s.food,
  }
}

/** Move whole weeks in local time, so daylight saving changes don't shift the boundary. */
export function addWeeks(monday: number, n: number): number {
  const d = new Date(monday)
  d.setDate(d.getDate() + 7 * n)
  return d.getTime()
}

/** Move whole days in local time. */
export function addDays(ts: number, n: number): number {
  const d = new Date(ts)
  d.setDate(d.getDate() + n)
  return d.getTime()
}

export function lastFullWeek(now: number): number {
  return addWeeks(weekStart(now), -1)
}

export function inLightWeek(s: CoachSnapshot, t: number): boolean {
  return s.lightWeeks.some((w) => t >= w.from && t < w.to)
}

export function isMinor(p: Pick<CoachProfile, 'age'>): boolean {
  return p.age !== null && p.age < 18
}

/** Weight-loss advice is for people we know are adults. */
export function knownAdult(p: Pick<CoachProfile, 'age'>): boolean {
  return p.age !== null && p.age >= 18
}

/** "chest", "chest and lats", "chest, lats and quads" */
export function listWords(xs: readonly string[]): string {
  if (xs.length <= 1) return xs[0] ?? ''
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`
}

export function round1(n: number): number { return Math.round(n * 10) / 10 }
export function roundTo(n: number, step: number): number {
  return Math.round(Math.round(n / step) * step * 1000) / 1000
}

export type AiChatState = 'hidden' | 'ask_age' | 'ask_consent' | 'on' | 'off'
/**
 * Whether AI chat is offered and on. It is for ages 18 and up, so it stays off until the age is known,
 * and is never offered to someone under 18. The built-in coach works in every state.
 */
export function aiChatState(available: boolean, age: number | null, setting: boolean | null): AiChatState {
  if (!available || (age !== null && age < 18)) return 'hidden'
  if (setting === false) return 'off'
  if (age === null) return 'ask_age'
  return setting === true ? 'on' : 'ask_consent'
}
