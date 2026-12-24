// Food log and targets. Other screens and the coach read days through getNutritionDay / getNutritionRange.
import { db as defaultDb, type WorkoutDB } from './db'
import type { Food, FoodEntry, Macros, Meal, NutritionTarget, TargetNumbers } from './types'
import { EMPTY_DETAILS, withProfileDefaults } from './profileDefaults'
import { addDays, dayRange } from '../logic/day'
import { normalizeBarcode } from '../logic/barcode'
import { sumMacros } from '../logic/macros'
import { commonFood, loadUsdaFoods, type FoodItem } from '../logic/commonFoods'
import { currentAge, toKg } from '../logic/profile'
import { checkManual, computeTarget, mayHaveCalorieTarget, type TargetInput } from '../logic/targets'

// ── What targets are based on ────────────────────────────────────────────────

export async function targetInput(profileId: number, now = Date.now(), db: WorkoutDB = defaultDb): Promise<TargetInput> {
  const row = await db.profiles.get(profileId)
  const p = row ? withProfileDefaults(row) : EMPTY_DETAILS
  const w = await db.body_weights.where('[profile_id+date]').between([profileId, -Infinity], [profileId, Infinity]).last()
  return {
    age: currentAge(p, now), sex: p.sex, height_cm: p.height_cm, goal: p.goal, activity: p.activity, training_days: p.training_days, diet: p.diet,
    weight_kg: w ? toKg(w.weight, w.unit) : null,
  }
}

// ── Targets ────────────────────────────────────────────────

export type TargetValues = Pick<NutritionTarget, 'mode' | 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g'>

export async function saveTarget(profileId: number, fromDay: string, t: TargetValues & Pick<NutritionTarget, 'from_import'>, db: WorkoutDB = defaultDb) {
  await db.transaction('rw', db.nutrition_targets, async () => {
    const same = await db.nutrition_targets.where('[profile_id+from_day]').equals([profileId, fromDay]).first()
    const row = { profile_id: profileId, from_day: fromDay, mode: t.mode, kcal: t.kcal, protein_g: t.protein_g, carbs_g: t.carbs_g, fat_g: t.fat_g, from_import: t.from_import }
    if (same) await db.nutrition_targets.update(same.id, row)
    else await db.nutrition_targets.add(row)
  })
}

const same = (a: TargetNumbers, b: TargetNumbers) => a.kcal === b.kcal && a.protein_g === b.protein_g && a.carbs_g === b.carbs_g && a.fat_g === b.fat_g

/** Change the target in force to `to`, if it still is `from`. False if it moved on, or `to` isn't allowed for this person. */
export async function swapTarget(profileId: number, day: string, from: TargetNumbers, to: TargetValues & Pick<NutritionTarget, 'from_import'>, now: number, db: WorkoutDB = defaultDb): Promise<boolean> {
  const current = (await db.nutrition_targets.where('profile_id').equals(profileId).sortBy('from_day')).findLast((t) => t.from_day <= day)
  if (!current || current.mode === 'off' || !same(current, from)) return false
  const { age, sex } = await targetInput(profileId, now, db)
  const problem = checkManual(to, age, sex)
  if (problem !== null && problem !== 'macros-exceed') return false
  await saveTarget(profileId, day, to, db)
  return true
}

/** Never hand out a calorie target to someone who shouldn't have one, whatever was stored. */
function gate(t: NutritionTarget, age: number | null): NutritionTarget {
  return mayHaveCalorieTarget(age) ? t : { ...t, kcal: null, carbs_g: null, fat_g: null }
}

/** Work out today's target from the saved profile and start using it. False if something is missing. */
export async function saveAutoTarget(profileId: number, day: string, db: WorkoutDB = defaultDb): Promise<boolean> {
  const { kcal, protein_g, carbs_g, fat_g, missing } = computeTarget(await targetInput(profileId, Date.now(), db))
  if (missing.length > 0 || protein_g === null) return false
  await saveTarget(profileId, day, { mode: 'auto', kcal, protein_g, carbs_g, fat_g }, db)
  return true
}

/** Weight or profile answers have moved the worked-out target noticeably since it was saved. */
export async function autoTargetIsStale(profileId: number, day: string, db: WorkoutDB = defaultDb): Promise<boolean> {
  const t = (await db.nutrition_targets.where('profile_id').equals(profileId).sortBy('from_day')).findLast((x) => x.from_day <= day)
  if (t?.mode !== 'auto') return false
  const now = computeTarget(await targetInput(profileId, Date.now(), db))
  return now.missing.length === 0 && Math.abs((now.kcal ?? 0) - (t.kcal ?? 0)) >= 50
}

// ── Reading days ───────────────────────────────────────────

export interface NutritionDay {
  day: string
  totals: Macros
  target: NutritionTarget | null
  entry_count: number
  /** something is logged, but less than half the calorie target: probably not the whole day */
  looks_partial: boolean
}

export async function getNutritionRange(profileId: number, from: string, to: string, db: WorkoutDB = defaultDb): Promise<NutritionDay[]> {
  const [entries, targets, input] = await Promise.all([
    db.food_entries.where('[profile_id+day]').between([profileId, from], [profileId, to], true, true).toArray(),
    db.nutrition_targets.where('profile_id').equals(profileId).sortBy('from_day'),
    targetInput(profileId, Date.now(), db),
  ])
  return dayRange(from, to).map((day) => {
    const list = entries.filter((e) => e.day === day)
    const row = targets.findLast((t) => t.from_day <= day)
    const target = row ? gate(row, input.age) : null
    const totals = sumMacros(list)
    return { day, totals, target, entry_count: list.length, looks_partial: list.length > 0 && !!target?.kcal && totals.kcal < target.kcal / 2 }
  })
}

export async function getNutritionDay(profileId: number, day: string, db: WorkoutDB = defaultDb): Promise<NutritionDay> {
  return (await getNutritionRange(profileId, day, day, db))[0]
}

export interface NutritionSummary {
  days_logged: number
  /** logged days that look complete; averages use only these */
  full_days: number
  average: Macros | null
}

export function summarizeNutrition(days: readonly NutritionDay[]): NutritionSummary {
  const logged = days.filter((d) => d.entry_count > 0)
  const full = logged.filter((d) => !d.looks_partial)
  const t = sumMacros(full.map((d) => d.totals))
  const avg = (n: number) => Math.round(n / full.length)
  return {
    days_logged: logged.length, full_days: full.length,
    average: full.length ? { kcal: avg(t.kcal), protein_g: avg(t.protein_g), carbs_g: avg(t.carbs_g), fat_g: avg(t.fat_g) } : null,
  }
}

// ── Logging ────────────────────────────────────────────────

export async function entriesForDay(profileId: number, day: string, db: WorkoutDB = defaultDb): Promise<FoodEntry[]> {
  return db.food_entries.where('[profile_id+day]').equals([profileId, day]).sortBy('id')
}

export async function addEntry(e: Omit<FoodEntry, 'id' | 'logged_at'>, db: WorkoutDB = defaultDb): Promise<number> {
  return db.food_entries.add({ ...e, logged_at: Date.now() })
}

/** Log a whole meal at once: all of it, or nothing. Returns the ids for undo. */
export async function addEntries(entries: readonly Omit<FoodEntry, 'id' | 'logged_at'>[], db: WorkoutDB = defaultDb): Promise<number[]> {
  const logged_at = Date.now()
  return db.transaction('rw', db.food_entries, () => db.food_entries.bulkAdd(entries.map((e) => ({ ...e, logged_at })), { allKeys: true }))
}

export async function updateEntry(id: number, changes: Partial<Omit<FoodEntry, 'id' | 'profile_id'>>, db: WorkoutDB = defaultDb) {
  await db.food_entries.update(id, changes)
}

export async function deleteEntry(id: number, db: WorkoutDB = defaultDb) {
  await db.food_entries.delete(id)
}

export async function deleteEntries(ids: readonly number[], db: WorkoutDB = defaultDb) {
  await db.food_entries.bulkDelete([...ids])
}

/** The latest earlier day (within two weeks) with this meal logged, to repeat in one tap. */
export async function lastMeal(profileId: number, meal: Meal, beforeDay: string, db: WorkoutDB = defaultDb) {
  const rows = await db.food_entries.where('[profile_id+day]')
    .between([profileId, addDays(beforeDay, -14)], [profileId, beforeDay], true, false).toArray()
  const mine = rows.filter((e) => e.meal === meal)
  if (mine.length === 0) return null
  const day = mine.reduce((a, e) => (e.day > a ? e.day : a), '')
  return { day, entries: mine.filter((e) => e.day === day).sort((a, b) => a.id - b.id) }
}

/** Copy an earlier meal into an empty one. Returns the new entries' ids for undo, or none if the meal already has food,
 *  so a double tap can't log it twice. */
export async function repeatEntries(entries: readonly FoodEntry[], day: string, meal: Meal, db: WorkoutDB = defaultDb): Promise<number[]> {
  if (entries.length === 0) return []
  const logged_at = Date.now()
  return db.transaction('rw', db.food_entries, async () => {
    const there = await db.food_entries.where('[profile_id+day]').equals([entries[0].profile_id, day]).filter((e) => e.meal === meal).count()
    if (there > 0) return []
    return db.food_entries.bulkAdd(entries.map(({ id: _id, ...e }) => ({ ...e, day, meal, logged_at })), { allKeys: true })
  })
}

/** What this person usually eats: most logged for this meal first, then overall. Keeps the last amount used. */
export async function usualFoods(profileId: number, meal: Meal, today: string, limit = 12, db: WorkoutDB = defaultDb): Promise<FoodEntry[]> {
  const rows = await db.food_entries.where('[profile_id+day]')
    .between([profileId, addDays(today, -60)], [profileId, today], true, true).toArray()
  const seen = new Map<string, { last: FoodEntry; score: number }>()
  for (const e of rows) {
    const key = e.food_ref ?? `quick:${e.name}`
    const s = seen.get(key) ?? { last: e, score: 0 }
    s.score += e.meal === meal ? 3 : 1
    if (e.id > s.last.id) s.last = e
    seen.set(key, s)
  }
  return [...seen.values()].sort((a, b) => b.score - a.score || b.last.id - a.last.id).slice(0, limit).map((s) => s.last)
}

// ── Own foods ──────────────────────────────────────────────

export function foodToItem(f: Food): FoodItem {
  return {
    ref: `food:${f.id}`, name: f.name, brand: f.brand, search: f.name_key, source: f.source, barcode: f.barcode,
    kcal: f.kcal, protein_g: f.protein_g, carbs_g: f.carbs_g, fat_g: f.fat_g, base_grams: f.base_grams, servings: f.servings,
  }
}

type FoodValues = Omit<FoodItem, 'ref' | 'search'>

function toRow(item: FoodValues): Omit<Food, 'id' | 'created_at' | 'archived'> {
  const name = item.name.trim().replace(/\s+/g, ' '), brand = item.brand.trim()
  return {
    name, brand, name_key: `${name} ${brand}`.trim().toLowerCase(), barcode: item.barcode && normalizeBarcode(item.barcode), source: item.source === 'off' ? 'off' : 'custom',
    kcal: item.kcal, protein_g: item.protein_g, carbs_g: item.carbs_g, fat_g: item.fat_g,
    base_grams: item.base_grams, servings: [...item.servings],
  }
}

/** Save a typed-in or looked-up food. The same barcode is only kept once. */
export async function saveFood(item: FoodValues, db: WorkoutDB = defaultDb): Promise<FoodItem> {
  const row: Omit<Food, 'id'> = { ...toRow(item), archived: false, created_at: Date.now() }
  return db.transaction('rw', db.foods, async () => {
    const old = row.barcode ? await db.foods.where('barcode').anyOf([...new Set([row.barcode, item.barcode!.trim()])]).first() : undefined
    if (old) { await db.foods.update(old.id, row); return foodToItem({ ...row, id: old.id }) }
    const id = await db.foods.add(row)
    return foodToItem({ ...row, id })
  })
}

/** Change one of your own foods. Logged days keep the numbers they had. */
export async function updateFood(ref: string, item: FoodValues, db: WorkoutDB = defaultDb): Promise<FoodItem> {
  const id = Number(ref.replace('food:', ''))
  await db.foods.update(id, toRow(item))
  return foodToItem((await db.foods.get(id))!)
}

export async function archiveFood(ref: string, db: WorkoutDB = defaultDb) {
  const id = Number(ref.replace('food:', ''))
  if (Number.isInteger(id)) await db.foods.update(id, { archived: true })
}

export async function ownFoods(db: WorkoutDB = defaultDb): Promise<FoodItem[]> {
  return (await db.foods.filter((f) => !f.archived).toArray()).map(foodToItem)
}

export async function resolveFood(ref: string | null, db: WorkoutDB = defaultDb): Promise<FoodItem | undefined> {
  if (!ref) return undefined
  if (ref.startsWith('common:')) return commonFood(ref)
  if (ref.startsWith('usda:')) return (await loadUsdaFoods()).find((f) => f.ref === ref)
  const f = await db.foods.get(Number(ref.replace('food:', '')))
  return f && foodToItem(f)
}
