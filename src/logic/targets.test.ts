import { describe, expect, it } from 'vitest'
import { calorieFloor, checkManual, computeTarget, restingEnergy, type TargetInput } from './targets'

const man: TargetInput = { age: 21, sex: 'male', height_cm: 180, weight_kg: 80, goal: 'health', activity: 'light', training_days: 4 }

describe('computeTarget', () => {
  it('uses Mifflin–St Jeor', () => {
    expect(restingEnergy(80, 180, 21, 'male')).toBe(1825)
    expect(restingEnergy(60, 165, 30, 'female')).toBeCloseTo(1320.25)
  })
  it('holds weight for health, strength and recomp', () => {
    for (const goal of ['health', 'strength', 'recomp'] as const) {
      const t = computeTarget({ ...man, goal })
      expect(t.kcal).toBe(t.maintenance)
      expect(t.kcal).toBe(2650) // 1825 × 1.45
    }
  })
  it('cuts by at most 500 and 20%, and adds at most 300', () => {
    const cut = computeTarget({ ...man, goal: 'fat_loss' }), bulk = computeTarget({ ...man, goal: 'muscle' })
    expect(cut.maintenance! - cut.kcal!).toBe(500)
    expect(bulk.kcal! - bulk.maintenance!).toBeLessThanOrEqual(300)
    const small = computeTarget({ ...man, sex: 'female', weight_kg: 65, height_cm: 160, activity: 'sedentary', training_days: 3, goal: 'fat_loss' })
    expect(small.maintenance! - small.kcal!).toBeLessThanOrEqual(small.maintenance! * 0.2 + 10)
  })
  it('never goes under the floor or resting energy, for any adult', () => {
    for (const sex of ['male', 'female', null] as const) for (const age of [18, 40, 90]) for (const cm of [145, 170, 200])
      for (const kg of [40, 60, 90, 160]) for (const activity of ['sedentary', 'light', null] as const) {
        const t = computeTarget({ age, sex, height_cm: cm, weight_kg: kg, goal: 'fat_loss', activity, training_days: 0 })
        expect(t.kcal!).toBeGreaterThanOrEqual(calorieFloor(sex))
        expect(t.kcal!).toBeGreaterThanOrEqual(restingEnergy(kg, cm, age, sex) - 5)
        expect(Math.min(t.protein_g!, t.carbs_g!, t.fat_g!)).toBeGreaterThanOrEqual(0)
        expect(Math.abs(t.protein_g! * 4 + t.carbs_g! * 4 + t.fat_g! * 9 - t.kcal!)).toBeLessThanOrEqual(50)
      }
  })
  it('does not cut for someone already underweight', () => {
    const t = computeTarget({ ...man, weight_kg: 55, goal: 'fat_loss' })
    expect(t.notes).toContain('no-deficit-low-weight')
    expect(t.kcal).toBe(t.maintenance)
  })
  it('gives under-18s protein only, whatever the goal', () => {
    const t = computeTarget({ ...man, age: 17, goal: 'fat_loss' })
    expect(t).toMatchObject({ kcal: null, carbs_g: null, fat_g: null, maintenance: null, notes: ['under-18'] })
    expect(t.protein_g).toBe(110)
  })
  it('asks for what is missing instead of guessing', () => {
    expect(computeTarget({ ...man, age: null, height_cm: null, weight_kg: null })).toMatchObject({ kcal: null, protein_g: null, missing: ['age', 'weight', 'height'] })
  })
  it('keeps carbs low on keto', () => { expect(computeTarget({ ...man, diet: 'keto' }).carbs_g).toBe(30) })
})

describe('checkManual', () => {
  const t = { kcal: 2000, protein_g: 150, carbs_g: 200, fat_g: 60 }
  it('accepts sensible numbers and enforces the floor', () => {
    expect(checkManual(t, 21, 'male')).toBeNull()
    expect(checkManual({ ...t, kcal: 1400 }, 21, 'male')).toBe('below-floor')
    expect(checkManual({ kcal: 1400, protein_g: 100, carbs_g: null, fat_g: null }, 21, 'female')).toBeNull()
    expect(checkManual({ ...t, kcal: 9000 }, 21, 'male')).toBe('too-high')
    expect(checkManual({ ...t, fat_g: 200 }, 21, 'male')).toBe('macros-exceed')
  })
  it('refuses calorie targets under 18 or with no age', () => {
    expect(checkManual(t, 17, 'male')).toBe('needs-adult')
    expect(checkManual(t, null, 'male')).toBe('needs-adult')
  })
})
