// Reads Open Food Facts answers. Data: Open Food Facts contributors, Open Database License.
// Entries are crowd-sourced, so anything incomplete or impossible is dropped.
import type { FoodItem } from './commonFoods'

export const OFF_FIELDS = 'code,product_name,brands,serving_size,serving_quantity,serving_quantity_unit,nutriments'

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isFinite(n) && n >= 0 ? n : null
}
const text = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const r1 = (n: number) => Math.round(n * 10) / 10

export function parseOffProduct(raw: unknown): FoodItem | null {
  if (typeof raw !== 'object' || raw === null) return null
  const p = raw as Record<string, unknown>
  const n = (typeof p.nutriments === 'object' && p.nutriments !== null ? p.nutriments : {}) as Record<string, unknown>
  const name = text(p.product_name).slice(0, 120)
  const kj = num(n['energy-kj_100g']) ?? num(n.energy_100g)
  const kcal = num(n['energy-kcal_100g']) ?? (kj === null ? null : kj / 4.184)
  const protein = num(n.proteins_100g), carbs = num(n.carbohydrates_100g), fat = num(n.fat_100g)
  if (!name || kcal === null || protein === null || carbs === null || fat === null) return null
  if (kcal > 910 || protein + carbs + fat > 105) return null
  const brand = text(Array.isArray(p.brands) ? p.brands[0] : p.brands).split(',')[0].trim().slice(0, 60)
  const grams = num(p.serving_quantity)
  const size = text(p.serving_size).slice(0, 40)
  const code = text(p.code)
  return {
    ref: null, name, brand, search: `${name} ${brand}`.toLowerCase(), source: 'off', barcode: /^\d{6,14}$/.test(code) ? code : null,
    kcal: r1(kcal), protein_g: r1(protein), carbs_g: r1(carbs), fat_g: r1(fat), base_grams: 100,
    servings: grams !== null && grams > 0 && grams <= 2000 ? [{ label: size || '1 serving', grams }] : [],
  }
}

/** Allows `max` calls in any `windowMs`. Their limit: 15 product reads a minute. */
export function rateLimiter(max: number, windowMs: number) {
  let calls: number[] = []
  return (now: number): boolean => {
    calls = calls.filter((t) => now - t < windowMs)
    if (calls.length >= max) return false
    calls.push(now)
    return true
  }
}
