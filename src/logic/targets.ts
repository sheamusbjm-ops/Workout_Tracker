// Daily calorie and macro targets. Calories are health advice, so this file is deliberately cautious:
// no calorie target for anyone under 18 or whose age we don't know, small deficits only, and hard floors.
import type { ActivityLevel, DietStyle, Goal, Macros } from '../db/types'

export type Sex = 'male' | 'female'

export interface TargetInput {
  age: number | null
  sex: Sex | null
  height_cm: number | null
  weight_kg: number | null
  goal: Goal | null
  /** life outside training */
  activity: ActivityLevel | null
  training_days: number | null
  diet?: DietStyle | null
}

export type TargetNote =
  | 'under-18' | 'no-deficit-low-weight' | 'floor' | 'assumed-activity' | 'assumed-sex' | 'assumed-goal'

export interface TargetResult {
  kcal: number | null
  protein_g: number | null
  carbs_g: number | null
  fat_g: number | null
  /** estimated calories to hold weight steady */
  maintenance: number | null
  missing: ('age' | 'height' | 'weight')[]
  notes: TargetNote[]
}

export const ADULT_AGE = 18
const ACTIVITY: Record<ActivityLevel, number> = { sedentary: 1.2, light: 1.35, active: 1.5, very_active: 1.7 }
/** Biggest daily cut: 500 kcal or 20% of maintenance, whichever is smaller (about 1 lb a week at most). */
const MAX_CUT = 500, MAX_CUT_SHARE = 0.2
const MAX_SURPLUS = 300, SURPLUS_SHARE = 0.1
const LOW_BMI = 18.5

/** The lowest calorie target the app will ever set or accept. */
export function calorieFloor(sex: Sex | null): number {
  return sex === 'female' ? 1200 : 1500
}

/** Calorie targets are for adults who told us their age. */
export function mayHaveCalorieTarget(age: number | null): boolean {
  return age !== null && age >= ADULT_AGE
}

/** Mifflin–St Jeor resting energy. Unknown sex uses the midpoint of the two constants. */
export function restingEnergy(kg: number, cm: number, age: number, sex: Sex | null): number {
  return 10 * kg + 6.25 * cm - 5 * age + (sex === 'male' ? 5 : sex === 'female' ? -161 : -78)
}

const round = (n: number, step: number) => Math.round(n / step) * step

export function computeTarget(p: TargetInput): TargetResult {
  const empty = { kcal: null, protein_g: null, carbs_g: null, fat_g: null, maintenance: null }
  const missing: TargetResult['missing'] = []
  if (p.age === null) missing.push('age')
  if (p.weight_kg === null) missing.push('weight')

  if (p.age !== null && p.age < ADULT_AGE) {
    // Growing bodies: a protein guide only.
    return { ...empty, protein_g: p.weight_kg === null ? null : round(Math.min(p.weight_kg * 1.4, 160), 5), missing: [], notes: ['under-18'] }
  }
  if (p.height_cm === null) missing.push('height')
  if (p.age === null || p.weight_kg === null || p.height_cm === null) return { ...empty, missing, notes: [] }

  const notes: TargetNote[] = []
  if (p.sex === null) notes.push('assumed-sex')
  if (p.activity === null) notes.push('assumed-activity')
  if (p.goal === null) notes.push('assumed-goal')
  const m2 = (p.height_cm / 100) ** 2
  const bmi = p.weight_kg / m2
  const rest = restingEnergy(p.weight_kg, p.height_cm, p.age, p.sex)
  const factor = ACTIVITY[p.activity ?? 'light'] + 0.025 * Math.min(7, Math.max(0, p.training_days ?? 0))
  const maintenance = rest * factor

  let goal = p.goal
  if (goal === 'fat_loss' && bmi < LOW_BMI) { goal = 'health'; notes.push('no-deficit-low-weight') }

  let kcal = maintenance
  if (goal === 'fat_loss') kcal -= Math.min(MAX_CUT, maintenance * MAX_CUT_SHARE)
  else if (goal === 'muscle') kcal += Math.min(MAX_SURPLUS, maintenance * SURPLUS_SHARE)
  const floor = Math.max(calorieFloor(p.sex), Math.ceil(rest / 10) * 10)
  if (kcal < floor) { kcal = floor; notes.push('floor') }
  kcal = Math.max(calorieFloor(p.sex), round(kcal, 10))

  // Protein from bodyweight, but not from weight far above a typical range for the height.
  const refKg = Math.min(p.weight_kg, 27.5 * m2)
  const protein = round(Math.min(refKg * (goal === 'fat_loss' ? 2 : goal === 'health' || goal === null ? 1.6 : 1.8), (kcal * 0.35) / 4), 5)
  let fat: number, carbs: number
  if (p.diet === 'keto') {
    carbs = 30
    fat = round((kcal - protein * 4 - carbs * 4) / 9, 5)
  } else {
    fat = round(Math.max((kcal * 0.28) / 9, refKg * 0.6), 5)
    carbs = round(Math.max(0, kcal - protein * 4 - fat * 9) / 4, 5)
  }
  return { kcal, protein_g: protein, carbs_g: carbs, fat_g: fat, maintenance: round(maintenance, 10), missing: [], notes }
}

/** Limits for the coach's food target check. Under 20 BMI counts as light: close enough to low that eating less isn't his call. */
export function foodLimits(p: TargetInput): { floor: number | null; light: boolean } {
  if (p.age === null || p.weight_kg === null || p.height_cm === null) return { floor: null, light: false }
  return {
    floor: Math.max(calorieFloor(p.sex), Math.ceil(restingEnergy(p.weight_kg, p.height_cm, p.age, p.sex) / 10) * 10),
    light: p.weight_kg / (p.height_cm / 100) ** 2 < 20,
  }
}

export type ManualProblem = 'needs-adult' | 'below-floor' | 'too-high' | 'macros-exceed'

/** Checks numbers a person typed in. The floor can't be overridden in the app. */
export function checkManual(t: { kcal: number | null } & { [K in Exclude<keyof Macros, 'kcal'>]: number | null }, age: number | null, sex: Sex | null): ManualProblem | null {
  if (t.kcal === null) return null
  if (!mayHaveCalorieTarget(age)) return 'needs-adult'
  if (t.kcal < calorieFloor(sex)) return 'below-floor'
  if (t.kcal > 7000) return 'too-high'
  const fromMacros = (t.protein_g ?? 0) * 4 + (t.carbs_g ?? 0) * 4 + (t.fat_g ?? 0) * 9
  return fromMacros > t.kcal * 1.1 ? 'macros-exceed' : null
}
