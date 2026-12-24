import { beforeAll, describe, expect, it } from 'vitest'
import type { FoodEntry } from '../db/types'
import { COMMON_FOODS, loadUsdaFoods, type FoodItem } from './commonFoods'
import { fmtAmount } from './macros'
import { mealNamed, mealSources, readMeal, savedRef, singular, type MealSources } from './mealText'

let base: MealSources
beforeAll(async () => { base = { own: [], common: COMMON_FOODS, usda: await loadUsdaFoods(), usual: [] } })
const read = (t: string, s: Partial<MealSources> = {}) => readMeal(t, { ...base, ...s })
  .map((i) => (i.check === 'food' ? `? ${i.said}` : `${i.food!.name} | ${fmtAmount(i.quantity, i.serving.label)}${i.check ? ' ~' : ''}`))

describe('reading a meal', () => {
  it.each([
    ['two eggs, toast with butter and a banana', ['Egg, boiled | 2 × 1 large', 'Whole wheat bread | 1 slice ~', 'Butter | 1 tbsp ~', 'Banana | 1 medium']],
    ['For breakfast I had 3 scrambled eggs two slices of bacon and a cup of coffee', ['Egg, scrambled | 3 × 1 large', 'Bacon, cooked | 2 × 1 slice', 'Coffee, black | 1 cup']],
    ['6oz grilled chicken breast, 1 1/2 cups of rice', ['Chicken breast, cooked | 170 g', 'White rice, cooked | 1.5 × 1 cup']],
    ['chicken 4 oz, rice 1 cup', ['Chicken breast, cooked | 113 g', 'White rice, cooked | 1 cup']],
    ['half an avocado on toast', ['Avocado | 1/2 avocado', 'Whole wheat bread | 1 slice ~']],
    ['a cup and a half of oatmeal with 2 tbsp peanut butter', ['Oatmeal, cooked with water | 1.5 × 1 cup', 'Peanut butter | 2 tbsp']],
    ['one and a half bagels', ['Bagel, plain | 1.5 × 1 bagel']],
    ['10 chicken nuggets', ['Chicken nuggets | 10 pieces']],
    ['8 nuggets', ['Chicken nuggets | 128 g']],
    ['two percent milk', ['Milk, 2% | 1 cup ~']],
    ['93/7 ground beef 4 oz', ['Ground beef 93/7, cooked | 113 g']],
    ['200g greek yogurt', ['Greek yogurt, plain nonfat | 200 g']],
    ['2 tbsp rice', ['White rice, cooked | 20 g']],
    ['a big mac and a coke', ['Big Mac | 1 burger', 'Cola | 1 can']],
  ])('%s', (text, want) => expect(read(text)).toEqual(want))

  it('leaves out what they did not eat', () => {
    expect(read('two eggs, no toast')).toEqual(['Egg, boiled | 2 × 1 large'])
    expect(read('chicken without rice')).toEqual([expect.stringMatching(/^Chicken breast.*~$/)])
  })
  it('asks about anything it does not know instead of picking something close', () => {
    for (const t of ['pad thai', 'quest bar', 'asdf qwer', 'chicken parmesan', 'turkey sandwich', 'caesar salad', 'a burrito']) expect(read(t), t).toEqual([`? ${t}`])
    expect(read('mac and cheese')).toEqual(['? macaroni and cheese'])
  })
  it('finds nothing in empty or odd text', () => {
    for (const t of ['', '   ', 'and and', '???', '12', 'i had', '0']) expect(read(t), t).toEqual([])
    expect(read('banana, '.repeat(200)).length).toBeLessThanOrEqual(20)
  })
  it('puts their own foods and usual choices first', () => {
    const bowl: FoodItem = { ref: 'food:1', name: 'Chicken and rice bowl', brand: '', search: 'chicken and rice bowl', source: 'custom', barcode: null, kcal: 620, protein_g: 45, carbs_g: 70, fat_g: 16, base_grams: null, servings: [{ label: '1 bowl', grams: null }] }
    expect(read('chicken and rice bowl and an apple', { own: [bowl] })).toEqual(['Chicken and rice bowl | 1 bowl ~', 'Apple | 1 medium'])
    expect(read('chicken', { own: [bowl] })[0]).toMatch(/^Chicken breast/) // not the bowl
    const usual = [{ food_ref: 'common:egg-fried', name: 'Egg, fried', quantity: 3, serving_label: '1 large' }] as FoodEntry[]
    expect(read('eggs', { usual })).toEqual(['Egg, fried | 3 × 1 large ~'])
    expect(read('2 eggs', { usual })).toEqual(['Egg, fried | 2 × 1 large'])
  })
})
it('knows a meal logged before by name only, and saves it the same way', () => {
  const usual = [{ food_ref: null, name: 'Beef chili', quantity: 2, serving_label: '1 plate', kcal: 1280, protein_g: 92, carbs_g: 110, fat_g: 56 }] as FoodEntry[]
  const [chili] = readMeal('a plate of beef chili', mealSources([], usual, base.common, base.usda))
  expect(chili).toMatchObject({ quantity: 1, check: null, serving: { label: '1 plate' }, food: { name: 'Beef chili', kcal: 640 } })
  expect(savedRef(chili.food!)).toBeNull()
})
it('reads which meal it was', () => {
  expect(['eggs for breakfast', 'Lunch: rice', 'dinner was steak', 'supper: soup', 'a breakfast burrito', 'eggs'].map((t) => t && mealNamed(t))).toEqual(['breakfast', 'lunch', 'dinner', 'dinner', null, null])
})
it('makes words singular the same way on both sides', () => {
  expect(['eggs', 'cookies', 'cookie', 'potatoes', 'berries', 'glass', 'hummus', 'fries'].map(singular)).toEqual(['egg', 'cooky', 'cooky', 'potato', 'berry', 'glass', 'hummus', 'fry'])
})
