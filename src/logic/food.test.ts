import { describe, expect, it } from 'vitest'
import { COMMON_FOODS, loadUsdaFoods, searchFoods } from './commonFoods'
import { addDays, dayKey, dayLabel, dayRange, mealFrom } from './day'
import { fmtAmount, GRAMS, parseAmount, perServing, portion, servingChoices, sumMacros } from './macros'
import { parseOffProduct, rateLimiter } from './openFoodFacts'

describe('days', () => {
  it('uses the local calendar day and crosses months, years and clock changes', () => {
    expect(dayKey(new Date(2026, 11, 31, 23, 59).getTime())).toBe('2026-12-31')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09')
    expect(dayRange('2026-10-31', '2026-11-02')).toEqual(['2026-10-31', '2026-11-01', '2026-11-02'])
    expect(dayLabel('2026-12-22', '2026-12-23')).toBe('Yesterday')
  })
})

describe('portions', () => {
  const chicken = COMMON_FOODS.find((f) => f.ref === 'common:chicken-breast')!
  it('scales by grams and by serving', () => {
    expect(portion(chicken, GRAMS, 200).kcal).toBe(330)
    expect(portion(chicken, chicken.servings[0], 1).protein_g).toBe(26.7)
  })
  it('scales foods with no known weight by count, without offering grams', () => {
    const bar = { kcal: 200, protein_g: 20, carbs_g: 22, fat_g: 7, base_grams: null, servings: [{ label: '1 bar', grams: null }] }
    expect(portion(bar, bar.servings[0], 1.5).kcal).toBe(300)
    expect(servingChoices(bar)).toHaveLength(1)
    expect(servingChoices(chicken).at(-1)).toBe(GRAMS)
  })
  it('shows any food per serving, like a label', () => {
    expect(perServing(chicken)).toMatchObject({ serving: { grams: 86 }, macros: { kcal: 141.9 } })
    expect(perServing({ ...chicken, servings: [] })).toMatchObject({ serving: { label: '100 g', grams: 100 }, macros: { kcal: 165 } })
  })
  it('adds up without floating point crumbs', () => {
    expect(sumMacros(Array(3).fill({ kcal: 0.1, protein_g: 0.1, carbs_g: 0.1, fat_g: 0.1 })).kcal).toBe(0.3)
  })
  it('reads typed amounts', () => {
    expect([parseAmount('1,5'), parseAmount('.5'), parseAmount('150')]).toEqual([1.5, 0.5, 150])
    for (const s of ['', '-1', '1e9', 'abc', '99999', '1.2.3']) expect(parseAmount(s)).toBeNull()
    expect([fmtAmount(150, 'g'), fmtAmount(1, '1 cup'), fmtAmount(2, '1 cup')]).toEqual(['150 g', '1 cup', '2 × 1 cup'])
  })
})

describe('built-in foods', () => {
  it('has unique ids, servings and plausible values', () => {
    expect(new Set(COMMON_FOODS.map((f) => f.ref)).size).toBe(COMMON_FOODS.length)
    for (const f of COMMON_FOODS) {
      expect(f.servings.length, f.name).toBeGreaterThan(0)
      expect(f.kcal, f.name).toBeLessThanOrEqual(900)
      expect(f.protein_g + f.carbs_g + f.fat_g, f.name).toBeLessThanOrEqual(101)
    }
  })
  it('finds foods by any word, other names included, best match first', () => {
    expect(searchFoods(COMMON_FOODS, 'chicken breast')[0].ref).toBe('common:chicken-breast')
    expect(searchFoods(COMMON_FOODS, 'porridge').map((f) => f.ref)).toContain('common:oats')
    expect(searchFoods(COMMON_FOODS, 'egg')[0].name).toMatch(/^Egg/)
    expect(searchFoods(COMMON_FOODS, '  ')).toEqual([])
  })
})

describe('USDA list', () => {
  it('loads thousands of unique foods with possible values, and finds them', async () => {
    const all = await loadUsdaFoods()
    expect(all.length).toBeGreaterThan(5900)
    expect(new Set(all.map((f) => f.ref)).size).toBe(all.length)
    expect(all.filter((f) => f.kcal > 910 || f.protein_g + f.carbs_g + f.fat_g > 105)).toEqual([])
    expect(searchFoods(all, 'trout').length).toBeGreaterThan(0)
  })
})

describe('Open Food Facts', () => {
  const good = { code: '3017620422003', product_name: 'Hazelnut  spread', brands: 'Brand A, Brand B', serving_size: '15 g', serving_quantity: '15',
    nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 } }
  it('reads a product', () => {
    expect(parseOffProduct(good)).toMatchObject({ name: 'Hazelnut spread', brand: 'Brand A', barcode: '3017620422003', kcal: 539, base_grams: 100, servings: [{ label: '15 g', grams: 15 }] })
  })
  it('falls back to kilojoules', () => {
    expect(parseOffProduct({ ...good, nutriments: { ...good.nutriments, 'energy-kcal_100g': undefined, energy_100g: 418.4 } })?.kcal).toBe(100)
  })
  it('drops incomplete and impossible entries', () => {
    expect(parseOffProduct({ ...good, product_name: '' })).toBeNull()
    expect(parseOffProduct({ ...good, nutriments: { ...good.nutriments, fat_100g: undefined } })).toBeNull()
    expect(parseOffProduct({ ...good, nutriments: { ...good.nutriments, 'energy-kcal_100g': 5390 } })).toBeNull()
    expect(parseOffProduct(undefined)).toBeNull()
  })
  it('limits how often it can be asked', () => {
    const ok = rateLimiter(2, 1000)
    expect([ok(0), ok(1), ok(2), ok(1001)]).toEqual([true, true, false, true])
  })
})

it('names an earlier meal by its day', () => {
  const from = (d: string) => mealFrom('dinner', d, '2026-12-24')
  expect(from('2026-12-23')).toBe('yesterday’s dinner')
  expect(from('2026-12-21')).toBe('Monday’s dinner')
  expect(from('2026-12-17')).toBe('dinner from Dec 17')
})
