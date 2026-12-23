// Options and small calculations for the personal profile. Shared by the interview and the profile screen.
import type { ActivityLevel, DietStyle, EquipmentAccess, Experience, Goal, Profile, Unit } from '../db/types'

export interface Option<T extends string | number> { value: T; label: string; note?: string }

/** The one place that says where answers live. Change it before any feature sends profile data off the device. */
export const PRIVACY_LINE = 'Your answers are saved on this phone. Nothing is sent anywhere unless you turn on AI chat.'

export const MIN_AGE = 13
export const MAX_AGE = 100

export const GOALS: Option<Goal>[] = [
  { value: 'muscle', label: 'Build muscle', note: 'Get bigger' },
  { value: 'strength', label: 'Get stronger', note: 'Move more weight' },
  { value: 'fat_loss', label: 'Lose fat', note: 'Lean out and keep muscle' },
  { value: 'recomp', label: 'Both at once', note: 'Build muscle while losing fat, slowly' },
  { value: 'health', label: 'Feel good and stay healthy' },
]
export const EXPERIENCE: Option<Experience>[] = [
  { value: 'beginner', label: 'Just starting', note: 'Under 6 months of steady lifting' },
  { value: 'intermediate', label: 'I know my way around', note: '6 months to 2 years' },
  { value: 'advanced', label: 'Been at it for years', note: 'More than 2 years' },
]
export const ACTIVITY: Option<ActivityLevel>[] = [
  { value: 'sedentary', label: 'Mostly sitting', note: 'Desk, classes, driving' },
  { value: 'light', label: 'On my feet some', note: 'Walking around, errands' },
  { value: 'active', label: 'On my feet most of the day', note: 'Retail, teaching, serving' },
  { value: 'very_active', label: 'Physical work', note: 'Construction, moving, farm work' },
]
export const EQUIPMENT_ACCESS: Option<EquipmentAccess>[] = [
  { value: 'full_gym', label: 'Full gym' },
  { value: 'home_gym', label: 'Home gym', note: 'Rack, bar and plates' },
  { value: 'dumbbells', label: 'Dumbbells or bands' },
  { value: 'bodyweight', label: 'Just my body' },
]
export const SEXES: Option<'male' | 'female'>[] = [
  { value: 'male', label: 'Male' }, { value: 'female', label: 'Female' },
]
export const DIETS: Option<DietStyle>[] = [
  { value: 'anything', label: 'I eat everything' },
  { value: 'vegetarian', label: 'Vegetarian' }, { value: 'vegan', label: 'Vegan' },
  { value: 'pescatarian', label: 'Pescatarian' }, { value: 'keto', label: 'Keto or low carb' },
  { value: 'halal', label: 'Halal' }, { value: 'kosher', label: 'Kosher' },
]
export const TRAINING_DAYS: Option<number>[] = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: n, label: String(n) }))
export const INJURY_AREAS = ['Neck', 'Shoulder', 'Elbow', 'Wrist', 'Upper back', 'Lower back', 'Hip', 'Knee', 'Ankle']
export const ALLERGENS = ['Milk', 'Eggs', 'Peanuts', 'Tree nuts', 'Soy', 'Wheat or gluten', 'Fish', 'Shellfish', 'Sesame']

export function labelOf<T extends string | number>(options: readonly Option<T>[], value: T | null): string | null {
  return options.find((o) => o.value === value)?.label ?? null
}

/** Age today, counting full years since they told us. Can lag a birthday by up to a year. */
export function currentAge(p: Pick<Profile, 'age' | 'age_at'>, now: number): number | null {
  if (p.age === null) return null
  if (p.age_at === null) return p.age
  const then = new Date(p.age_at), d = new Date(now)
  let years = d.getFullYear() - then.getFullYear()
  if (d.getMonth() < then.getMonth() || (d.getMonth() === then.getMonth() && d.getDate() < then.getDate())) years--
  return p.age + Math.max(0, years)
}

const LB_PER_KG = 2.2046226218
export const toKg = (w: number, unit: Unit) => (unit === 'kg' ? w : w / LB_PER_KG)

export function cmToFtIn(cm: number): { ft: number; inch: number } {
  const total = Math.round(cm / 2.54)
  return { ft: Math.floor(total / 12), inch: total % 12 }
}
export const ftInToCm = (ft: number, inch: number) => Math.round((ft * 12 + inch) * 2.54 * 10) / 10

export function fmtHeight(cm: number, unit: Unit): string {
  if (unit === 'kg') return `${Math.round(cm)} cm`
  const { ft, inch } = cmToFtIn(cm)
  return `${ft}′${inch}″`
}

/** Parse a typed number ("72,5" works too) and keep it only when it is in range. */
export function parseInRange(text: string, min: number, max: number): number | null {
  const s = text.trim().replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(s)) return null
  const n = Number(s)
  return n >= min && n <= max ? n : null
}
export const parseAge = (t: string) => { const n = parseInRange(t, MIN_AGE, MAX_AGE); return n !== null && Number.isInteger(n) ? n : null }
export const parseWeight = (t: string, unit: Unit) => (unit === 'kg' ? parseInRange(t, 25, 350) : parseInRange(t, 55, 770))
export const validHeight = (cm: number) => cm >= 100 && cm <= 250

export const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())
export const validPhone = (s: string) => /^[+\d\s().-]+$/.test(s.trim()) && s.replace(/\D/g, '').length >= 7 && s.replace(/\D/g, '').length <= 15

/** True when a goal weight is under a BMI of 18.5 for this height. */
export function goalTooLow(weight: number, unit: Unit, heightCm: number | null): boolean {
  if (heightCm === null) return false
  return toKg(weight, unit) / (heightCm / 100) ** 2 < 18.5
}
