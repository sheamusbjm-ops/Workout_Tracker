import type { Portionable } from './macros'
import { COMMON_FOOD_ROWS } from './commonFoodsData'

export interface FoodItem extends Portionable {
  /** 'common:<id>', 'usda:<name>' or 'food:<id>'; null = looked up online and not saved yet */
  ref: string | null
  name: string
  brand: string
  search: string
  source: 'common' | 'usda' | 'custom' | 'off'
  barcode: string | null
}

export const COMMON_FOODS: readonly FoodItem[] = COMMON_FOOD_ROWS.map(([id, name, alias, kcal, protein_g, carbs_g, fat_g, servings]) => ({
  ref: `common:${id}`, name, brand: '', search: `${name} ${alias}`.toLowerCase(), source: 'common' as const, barcode: null,
  kcal, protein_g, carbs_g, fat_g, base_grams: 100, servings: servings.map(([label, grams]) => ({ label, grams })),
}))

const byRef = new Map(COMMON_FOODS.map((f) => [f.ref, f]))
export const commonFood = (ref: string) => byRef.get(ref)

/** Every word must match; names that start with the query come first, own foods before built-in ones, shorter names before longer. */
export function searchFoods(items: readonly FoodItem[], query: string): FoodItem[] {
  const q = query.trim().toLowerCase()
  const words = q.split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const rank = (f: FoodItem) =>
    (f.name.toLowerCase().startsWith(q) ? 0 : f.name.toLowerCase().includes(q) ? 1 : 2) + (f.source === 'common' ? 0.5 : 0)
  return items.filter((f) => words.every((w) => f.search.includes(w)))
    .sort((a, b) => rank(a) - rank(b) || a.name.length - b.name.length || a.name.localeCompare(b.name))
}

let usda: Promise<readonly FoodItem[]> | undefined

/** The full USDA list (about 5,900 foods, per 100 g). Loaded when first searched, and stored with the app so it works offline. */
export function loadUsdaFoods(): Promise<readonly FoodItem[]> {
  usda ??= import('./usdaFoods.json?raw').then(({ default: raw }) =>
    (JSON.parse(raw) as [string, number, number, number, number][]).map(([name, kcal, protein_g, carbs_g, fat_g]) => ({
      ref: `usda:${name}`, name, brand: '', search: name.toLowerCase(), source: 'usda' as const, barcode: null,
      kcal, protein_g, carbs_g, fat_g, base_grams: 100, servings: [{ label: '1 oz', grams: 28.35 }],
    })))
  usda.catch(() => { usda = undefined })
  return usda
}
