import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { exportBackup, restoreBackup } from './backup'
import { logBodyWeight } from './bodyweight'
import { WorkoutDB } from './db'
import { lookupBarcode } from './foodLookup'
import {
  addEntry, autoTargetIsStale, archiveFood, deleteEntries, entriesForDay, getNutritionDay, getNutritionRange, lastMeal, ownFoods, repeatEntries, resolveFood,
  saveAutoTarget, saveFood, saveTarget, summarizeNutrition, updateFood, usualFoods,
} from './nutrition'
import { EMPTY_DETAILS } from './profileDefaults'
import { deleteProfile, updateProfile } from './repo'
import type { FoodEntry, Meal } from './types'
import { loadUsdaFoods, searchFoods } from '../logic/commonFoods'

let db: WorkoutDB
let me: number
beforeEach(async () => {
  db = new WorkoutDB(`n-${Math.random()}`)
  me = await db.profiles.add({ ...EMPTY_DETAILS, name: 'Me', unit: 'lb', split_id: null })
})
afterEach(async () => { await db.delete() })

const adult = { age: 21, age_at: Date.now(), sex: 'male', height_cm: 180, goal: 'fat_loss', activity: 'light', training_days: 4 } as const
const eat = (day: string, meal: Meal, name: string, kcal: number, extra: Partial<FoodEntry> = {}) =>
  addEntry({ profile_id: me, day, meal, food_ref: `common:${name}`, name, quantity: 1, serving_label: '1 cup', kcal, protein_g: 10, carbs_g: 10, fat_g: 5, ...extra }, db)

describe('targets', () => {
  it('works one out from the profile, and past days keep the target they had', async () => {
    expect(await saveAutoTarget(me, '2026-12-01', db)).toBe(false)
    await updateProfile(me, adult, db)
    await logBodyWeight(me, Date.now(), 80, 'kg', db)
    expect(await saveAutoTarget(me, '2026-12-01', db)).toBe(true)
    await saveTarget(me, '2026-12-10', { mode: 'manual', kcal: 2500, protein_g: 170, carbs_g: null, fat_g: null }, db)
    expect(await getNutritionDay(me, '2026-11-30', db)).toMatchObject({ target: null })
    expect((await getNutritionDay(me, '2026-12-09', db)).target?.kcal).toBe(2150)
    expect((await getNutritionDay(me, '2026-12-10', db)).target?.kcal).toBe(2500)
  })
  it('flags a worked-out target once weight has moved it', async () => {
    await updateProfile(me, adult, db)
    await logBodyWeight(me, Date.now(), 80, 'kg', db)
    await saveAutoTarget(me, '2026-12-01', db)
    expect(await autoTargetIsStale(me, '2026-12-02', db)).toBe(false)
    await logBodyWeight(me, Date.now(), 70, 'kg', db)
    expect(await autoTargetIsStale(me, '2026-12-02', db)).toBe(true)
  })
  it('hides any stored calorie target if the person is under 18 or has no age', async () => {
    await saveTarget(me, '2026-12-01', { mode: 'manual', kcal: 1500, protein_g: 120, carbs_g: 100, fat_g: 50 }, db)
    expect((await getNutritionDay(me, '2026-12-02', db)).target).toMatchObject({ kcal: null, protein_g: 120, carbs_g: null })
    await updateProfile(me, { ...adult, age: 16 }, db)
    expect((await getNutritionDay(me, '2026-12-02', db)).target?.kcal).toBeNull()
  })
})

describe('days', () => {
  it('totals each day and leaves half-logged days out of averages', async () => {
    await updateProfile(me, adult, db)
    await saveTarget(me, '2026-12-01', { mode: 'manual', kcal: 2000, protein_g: 150, carbs_g: null, fat_g: null }, db)
    await eat('2026-12-20', 'lunch', 'a', 1200); await eat('2026-12-20', 'dinner', 'b', 700)
    await eat('2026-12-21', 'breakfast', 'a', 300)
    await db.food_entries.add({ ...(await entriesForDay(me, '2026-12-20', db))[0], id: 999, profile_id: me + 1 })
    const days = await getNutritionRange(me, '2026-12-19', '2026-12-21', db)
    expect(days.map((d) => [d.totals.kcal, d.entry_count, d.looks_partial])).toEqual([[0, 0, false], [1900, 2, false], [300, 1, true]])
    expect(summarizeNutrition(days)).toEqual({ days_logged: 2, full_days: 1, average: { kcal: 1900, protein_g: 20, carbs_g: 20, fat_g: 10 } })
    expect(summarizeNutrition([])).toEqual({ days_logged: 0, full_days: 0, average: null })
  })
})

it('deleting a leftover lifter removes their food log too', async () => {
  const other = await db.profiles.add({ ...EMPTY_DETAILS, name: 'Other', unit: 'lb', split_id: null })
  await eat('2026-12-20', 'lunch', 'a', 100); await eat('2026-12-20', 'lunch', 'a', 100, { profile_id: other })
  await saveTarget(other, '2026-12-20', { mode: 'off', kcal: null, protein_g: null, carbs_g: null, fat_g: null }, db)
  await deleteProfile(other, db)
  expect([await db.food_entries.count(), await db.nutrition_targets.count()]).toEqual([1, 0])
})

describe('quick repeat', () => {
  it('copies the latest earlier meal of the same kind', async () => {
    await eat('2026-12-18', 'breakfast', 'old', 100)
    await eat('2026-12-21', 'breakfast', 'oats', 150); await eat('2026-12-21', 'breakfast', 'banana', 105)
    await eat('2026-12-22', 'lunch', 'rice', 200)
    const last = (await lastMeal(me, 'breakfast', '2026-12-23', db))!
    expect([last.day, last.entries.map((e) => e.name)]).toEqual(['2026-12-21', ['oats', 'banana']])
    await repeatEntries(last.entries, '2026-12-23', 'breakfast', db)
    expect((await getNutritionDay(me, '2026-12-23', db)).totals.kcal).toBe(255)
    expect(await lastMeal(me, 'dinner', '2026-12-23', db)).toBeNull()
  })
  it('repeats only into an empty meal, and undo removes just those entries', async () => {
    await eat('2026-12-22', 'dinner', 'rice', 200); await eat('2026-12-22', 'dinner', 'chicken', 300)
    await eat('2026-12-23', 'lunch', 'soup', 150)
    const last = (await lastMeal(me, 'dinner', '2026-12-23', db))!
    const both = await Promise.all([repeatEntries(last.entries, '2026-12-23', 'dinner', db), repeatEntries(last.entries, '2026-12-23', 'dinner', db)])
    const ids = both.flat()
    expect(ids).toHaveLength(2)
    expect((await getNutritionDay(me, '2026-12-23', db)).entry_count).toBe(3)
    await deleteEntries(ids, db)
    expect((await entriesForDay(me, '2026-12-23', db)).map((e) => e.name)).toEqual(['soup'])
    expect((await entriesForDay(me, '2026-12-22', db))).toHaveLength(2)
  })
  it('ranks usual foods for the meal and keeps the last amount', async () => {
    await eat('2026-12-20', 'breakfast', 'oats', 150); await eat('2026-12-21', 'breakfast', 'oats', 300, { quantity: 2 })
    await eat('2026-12-21', 'dinner', 'rice', 200); await eat('2026-12-22', 'dinner', 'rice', 200); await eat('2026-12-22', 'lunch', 'rice', 200)
    const usual = await usualFoods(me, 'breakfast', '2026-12-23', 12, db)
    expect(usual.map((e) => [e.name, e.quantity])).toEqual([['oats', 2], ['rice', 1]])
  })
})

describe('own foods', () => {
  const bar = { name: ' Protein  bar ', brand: 'X', source: 'custom' as const, barcode: '12345678', kcal: 200, protein_g: 20, carbs_g: 20, fat_g: 7, base_grams: null, servings: [{ label: '1 bar', grams: null }] }
  it('saves, dedupes by barcode, and archives without breaking the log', async () => {
    const f = await saveFood(bar, db)
    expect((await saveFood({ ...bar, kcal: 210 }, db)).ref).toBe(f.ref)
    expect(await ownFoods(db)).toMatchObject([{ name: 'Protein bar', kcal: 210 }])
    await archiveFood(f.ref!, db)
    expect(await ownFoods(db)).toEqual([])
    expect((await resolveFood(f.ref, db))?.name).toBe('Protein bar')
  })
  it('finds a USDA food again from the log', async () => {
    const [f] = searchFoods(await loadUsdaFoods(), 'trout')
    expect(await resolveFood(f.ref, db)).toEqual(f)
  })
  it('can be changed later, and logged days keep their numbers', async () => {
    const f = await saveFood({ ...bar, barcode: '036000291452' }, db)
    expect(f.barcode).toBe('0036000291452')
    await eat('2026-12-20', 'lunch', 'Protein bar', 200, { food_ref: f.ref })
    const changed = await updateFood(f.ref!, { ...bar, name: 'Better bar', kcal: 250, barcode: null }, db)
    expect(changed).toMatchObject({ ref: f.ref, name: 'Better bar', search: 'better bar x', kcal: 250, barcode: null })
    expect((await entriesForDay(me, '2026-12-20', db))[0].kcal).toBe(200)
  })
  it('goes into backups, and older backups still restore', async () => {
    await saveFood(bar, db); await eat('2026-12-20', 'lunch', 'a', 1200)
    const b = JSON.parse(JSON.stringify(await exportBackup(db)))
    await db.food_entries.clear()
    await restoreBackup(b, db)
    expect(await db.food_entries.count()).toBe(1)
    for (const t of ['foods', 'food_entries', 'nutrition_targets']) delete b.tables[t]
    await restoreBackup(b, db)
    expect(await db.food_entries.count()).toBe(0)
  })
})

describe('online lookup', () => {
  const reply = (status: number, body: unknown) => {
    const calls: { url: string; init?: RequestInit }[] = []
    const f = (async (url: string, init?: RequestInit) => { calls.push({ url, init }); return new Response(JSON.stringify(body), { status }) }) as unknown as typeof fetch
    return { f, calls }
  }
  const nutella = { product: { code: '3017620422003', product_name: 'Nutella', brands: 'Ferrero, Nutella', nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 } } }
  it('sends only the barcode, with no cookies or page address', async () => {
    const { f, calls } = reply(200, nutella)
    expect(await lookupBarcode('3017620422003', f, 1e6)).toMatchObject({ ok: true, food: { name: 'Nutella', brand: 'Ferrero', kcal: 539 } })
    expect(calls[0].url).toMatch(/\/api\/v2\/product\/3017620422003\.json\?fields=/)
    expect(calls[0].init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' })
  })
  it('never sends words', async () => {
    const { f, calls } = reply(200, nutella)
    expect(await lookupBarcode('oat bar', f, 1e6)).toEqual({ ok: true, food: null })
    expect(calls).toHaveLength(0)
  })
  it('treats unknown barcodes as no match', async () => {
    expect(await lookupBarcode('00000000', reply(404, {}).f, 1e6)).toEqual({ ok: true, food: null })
    expect(await lookupBarcode('00000000', reply(200, { status: 0 }).f, 1e6)).toEqual({ ok: true, food: null })
  })
  it('reports trouble instead of throwing, and stops before their limit', async () => {
    expect(await lookupBarcode('12345678', reply(503, {}).f, 2e6)).toEqual({ ok: false, reason: 'busy' })
    expect(await lookupBarcode('12345678', (async () => { throw new TypeError('x') }) as unknown as typeof fetch, 2e6)).toEqual({ ok: false, reason: 'failed' })
    const { f, calls } = reply(200, {})
    for (let i = 0; i < 20; i++) await lookupBarcode('12345678', f, 3e6)
    expect(calls).toHaveLength(12)
  })
})
