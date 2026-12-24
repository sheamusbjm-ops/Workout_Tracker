import type { Macros, Meal, Serving } from '../db/types'

export const MEALS: readonly { id: Meal; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snacks' },
]

export const mealLabel = (m: Meal) => MEALS.find((x) => x.id === m)!.label

export function mealForHour(hour: number): Meal {
  if (hour >= 4 && hour < 11) return 'breakfast'
  if (hour >= 11 && hour < 15) return 'lunch'
  if (hour >= 17 && hour < 22) return 'dinner'
  return 'snack'
}

export const ZERO: Macros = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }

const r1 = (n: number) => Math.round(n * 10) / 10

export function scaleMacros(m: Macros, factor: number): Macros {
  return { kcal: r1(m.kcal * factor), protein_g: r1(m.protein_g * factor), carbs_g: r1(m.carbs_g * factor), fat_g: r1(m.fat_g * factor) }
}

export function sumMacros(items: readonly Macros[]): Macros {
  const t = { ...ZERO }
  for (const m of items) { t.kcal += m.kcal; t.protein_g += m.protein_g; t.carbs_g += m.carbs_g; t.fat_g += m.fat_g }
  return { kcal: r1(t.kcal), protein_g: r1(t.protein_g), carbs_g: r1(t.carbs_g), fat_g: r1(t.fat_g) }
}

/** Anything that can be portioned out: built-in, typed in, or looked up. */
export interface Portionable extends Macros {
  /** macros are for this many grams; null = for one of servings[0] */
  base_grams: number | null
  servings: readonly Serving[]
}

export const GRAMS: Serving = { label: 'g', grams: 1 }

/** Servings to offer. Grams are always available when the weight is known. */
export function servingChoices(f: Portionable): Serving[] {
  const known = f.base_grams !== null
  return known ? [...f.servings.filter((s) => s.grams !== null), GRAMS] : f.servings.slice(0, 1)
}

export function portion(f: Portionable, serving: Serving, quantity: number): Macros {
  const factor = f.base_grams === null || serving.grams === null ? quantity : (serving.grams * quantity) / f.base_grams
  return scaleMacros(f, factor)
}

/** A typed number: accepts "1,5" and rejects anything negative, blank or silly. */
export function parseAmount(text: string, max = 10_000): number | null {
  const t = text.trim().replace(',', '.')
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null
  const n = Number(t)
  return n <= max ? n : null
}

export function fmtAmount(quantity: number, label: string): string {
  const q = String(Math.round(quantity * 100) / 100)
  if (label === 'g') return `${q} g`
  // "1 cup" × 2 reads as "2 × 1 cup"
  return quantity === 1 ? label : `${q} × ${label}`
}

/** A food's numbers for one of its usual servings (100 g when none is known), as a label would show them. */
export function perServing(f: Portionable): { macros: Macros; serving: Serving } {
  const serving = servingChoices(f)[0] ?? { label: '1 serving', grams: null }
  const s = serving.label === 'g' ? { label: '100 g', grams: 100 } : serving
  return { macros: portion(f, s, 1), serving: s }
}

export const MACRO_FIELDS = [['kcal', 'Calories'], ['protein_g', 'Protein (g)'], ['carbs_g', 'Carbs (g)'], ['fat_g', 'Fat (g)']] as const
export type MacroText = Record<keyof Macros, string>

export function macroText(m?: Macros): MacroText {
  return m ? { kcal: String(m.kcal), protein_g: String(m.protein_g), carbs_g: String(m.carbs_g), fat_g: String(m.fat_g) } : { kcal: '', protein_g: '', carbs_g: '', fat_g: '' }
}

/** Calories are required; blank macros count as 0. null = something isn't a number. */
export function readMacros(t: MacroText): Macros | null {
  const get = (s: string) => (s.trim() === '' ? 0 : parseAmount(s))
  const kcal = parseAmount(t.kcal), protein_g = get(t.protein_g), carbs_g = get(t.carbs_g), fat_g = get(t.fat_g)
  return kcal === null || protein_g === null || carbs_g === null || fat_g === null ? null : { kcal, protein_g, carbs_g, fat_g }
}
