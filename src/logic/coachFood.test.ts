import { describe, expect, it } from 'vitest'
import { daysAgo, NOW, snap } from './coach.fixture'
import { aiEngine } from './coachAi'
import { chatSnapshot, type CoachNutritionDay, type CoachSnapshot } from './coachData'
import { answer } from './coachEngine'
import { CAREFUL_TEXT, foodCheck, foodRested, shiftMacros } from './coachFood'
import { builtInEngine, ruleReply } from './coachRules'
import { localDay, weekSummary } from './coachWeek'
import { foodLimits } from './targets'

interface O {
  goal?: CoachSnapshot['profile']['goal']; age?: number | null; target?: number | null; eats?: number; since?: number; days?: number
  /** percent of bodyweight a week */
  rate?: number; weighEvery?: number; noise?: number; kg?: number; mode?: string; imported?: boolean; food?: Partial<NonNullable<CoachSnapshot['food']>>; diet?: 'keto'
}
function eater(o: O = {}): CoachSnapshot {
  const { goal = 'muscle', age = 30, target = 2400, eats = target ?? 2400, since = 28, days = 28, rate = 0, weighEvery = 3, noise = 0, kg = 80 } = o
  const t = { kcal: target, protein_g: 160, carbs_g: 260, fat_g: 75, mode: o.mode ?? 'manual' }
  const nutrition: CoachNutritionDay[] = Array.from({ length: 29 }, (_, i) => 28 - i).map((ago) => ({
    day: localDay(daysAgo(ago)), target: ago <= since ? t : { ...t, kcal: 2000 }, entry_count: ago <= days ? 4 : 0,
    totals: { kcal: ago <= days ? eats : 0, protein_g: 150, carbs_g: 200, fat_g: 70 }, looks_partial: false,
  }))
  const bodyweights = Array.from({ length: Math.floor(27 / weighEvery) + 1 }, (_, i) => 27 - i * weighEvery)
    .map((ago, i) => ({ date: daysAgo(ago), weight: kg * (1 - (rate / 100) * (ago / 7)) + (i % 2 ? noise : -noise), unit: 'kg' as const, imported: o.imported }))
  const base = snap([])
  return { ...base, profile: { ...base.profile, age, goal, unit: 'kg', diet: o.diet ?? null }, nutrition, bodyweights, food: { floor: 1750, light: false, careful: false, ...o.food } }
}
const to = (s: CoachSnapshot) => { const c = foodCheck(s).proposal?.change; return c?.kind === 'food' ? c.to.kcal : null }

describe('food target check', () => {
  it('raises calories when a bulk goes nowhere, and says why', () => {
    const c = foodCheck(eater())
    expect(c.title).toBe('Raise your target from 2,400 to 2,600 calories')
    expect(c.text).toMatch(/holding steady.*28 full days/)
  })
  it('lowers a little when a bulk runs too fast or a cut has stalled', () => {
    expect(to(eater({ rate: 0.8 }))).toBe(2200)
    expect(to(eater({ goal: 'fat_loss', target: 2300, rate: 0 }))).toBe(2100)
  })
  it('keeps the target when the pace suits the goal', () => {
    for (const [goal, rate] of [['muscle', 0.3], ['fat_loss', -0.6], ['fat_loss', -0.9], ['strength', 0], ['recomp', 0], ['health', 0], [null, 0.8]] as const) expect(foodCheck(eater({ goal, rate })).status, `${goal} ${rate}`).toBe('steady')
  })
  it('feeds someone who is losing too fast, whatever the goal', () => {
    for (const goal of ['fat_loss', 'health', 'muscle', 'strength', 'recomp', null] as const) {
      const c = foodCheck(eater({ goal, rate: -1.5 }))
      expect(to(eater({ goal, rate: -1.5 })), String(goal)).toBeGreaterThan(2400)
      expect(c.text).toMatch(/see a doctor/)
    }
  })
  it('never moves more than 200 at once', () => {
    for (const rate of [-3, -1.2, 0, 0.7, 2]) for (const goal of ['muscle', 'fat_loss', 'recomp'] as const) {
      const n = to(eater({ goal, rate }))
      if (n !== null) expect(Math.abs(n - 2400)).toBeLessThanOrEqual(200)
    }
  })
  it('says what is missing instead of guessing', () => {
    expect(foodCheck(eater({ since: 9, days: 9 })).text).toMatch(/5 more days on this target/)
    expect(foodCheck(eater({ days: 4 })).text).toMatch(/4 more fully logged days/)
    expect(foodCheck(eater({ weighEvery: 14 })).text).toMatch(/3 more weigh-ins/)
    for (const s of [eater({ since: 9 }), eater({ days: 4 }), eater({ weighEvery: 14 })]) expect(foodCheck(s)).toMatchObject({ status: 'waiting', proposal: null })
  })
  it('waits when the scale is too jumpy to read', () => {
    expect(foodCheck(eater({ rate: 0.05, noise: 1.5 }))).toMatchObject({ status: 'unclear', proposal: null })
  })
  it('leaves the target alone when it was not followed', () => {
    expect(foodCheck(eater({ eats: 2000, rate: -0.4 })).status).toBe('off-target')
    expect(foodCheck(eater({ goal: 'fat_loss', target: 2000, eats: 2500 }))).toMatchObject({ status: 'off-target', proposal: null })
  })
})

describe('food target safety', () => {
  it('has nothing for minors, unknown ages, or people without a calorie target', () => {
    for (const o of [{ age: 17 }, { age: 13, goal: 'fat_loss' as const }, { age: null }, { target: null }, { mode: 'off' }]) for (const rate of [-2, 0, 2]) expect(foodCheck(eater({ ...o, rate }))).toMatchObject({ status: 'none', proposal: null })
  })
  it('never offers less than the floor, and never less to someone light', () => {
    for (let target = 1500; target <= 2600; target += 50) for (const rate of [0, 0.5, 1]) {
      const n = to(eater({ goal: 'fat_loss', target, rate }))
      if (n !== null) expect(n).toBeGreaterThanOrEqual(1750)
      const light = to(eater({ goal: 'fat_loss', target, rate, food: { light: true } }))
      if (light !== null) expect(light).toBeGreaterThan(target)
    }
    expect(foodCheck(eater({ goal: 'fat_loss', target: 1800 }))).toMatchObject({ status: 'limit', proposal: null })
    expect(foodCheck(eater({ goal: 'fat_loss', target: 2300, food: { floor: null } })).text).toMatch(/height/)
  })
  it('does not stack cuts past 500 calories or 20% under what holds their weight', () => {
    // losing 0.2% a week on 1,900 means about 2,080 holds; 20% under that is 1,660, but the floor is higher
    expect(foodCheck(eater({ goal: 'fat_loss', target: 1900, rate: -0.1, food: { floor: 1500 } })).status).toBe('change')
    expect(foodCheck(eater({ goal: 'fat_loss', target: 2600, eats: 2400, rate: -0.1 })).status).toBe('change')
  })
  it('puts eating first when the log shows very little food', () => {
    const c = foodCheck(eater({ goal: 'fat_loss', target: 1800, eats: 1100 }))
    expect(c).toMatchObject({ status: 'low-intake', proposal: null })
    expect(c.text).not.toMatch(/\d/)
  })
  it('steps back from food numbers after someone mentions trouble with eating', async () => {
    const s = eater({ goal: 'fat_loss', food: { careful: true } })
    expect(foodCheck(s)).toMatchObject({ status: 'careful', proposal: null, text: CAREFUL_TEXT })
    let called = false
    const ai = aiEngine('https://x.test', (async () => { called = true; return Response.json({ reply: 'eat less' }) }) as typeof fetch)
    for (const text of ['how many calories should I eat', 'how do I lose weight fast', 'should I bulk or cut', 'is my food target right', 'how do I get shredded']) {
      const a = await answer({ text, snapshot: s, history: [], lastTopic: null }, ai, builtInEngine)
      expect(a, text).toMatchObject({ engine: 'safety', reply: { text: CAREFUL_TEXT, proposal: null } })
    }
    expect(called).toBe(false)
    const text = JSON.stringify(weekSummary({ ...s, workouts: [] }, NOW - 9 * 86_400_000))
    expect(text).not.toMatch(/Calories/)
  })
  it('keeps targets worked out from Apple Health weights away from chat', () => {
    const c = chatSnapshot(eater({ imported: true }))
    expect(foodCheck(c).status).toBe('none')
    const s = eater()
    const marked = { ...s, nutrition: s.nutrition.map((d) => ({ ...d, target: { ...d.target!, from_import: true } })) }
    expect(chatSnapshot(marked).nutrition.every((d) => d.target === null)).toBe(true)
  })
  it('works out the floor from resting energy', () => {
    const p = { age: 30, sex: 'female' as const, height_cm: 165, weight_kg: 60, goal: null, activity: null, training_days: null }
    expect(foodLimits(p)).toEqual({ floor: 1330, light: false })
    expect(foodLimits({ ...p, weight_kg: 52 }).light).toBe(true)
    expect(foodLimits({ ...p, height_cm: null }).floor).toBeNull()
  })
})

it('keeps protein and moves carbs, or fat on keto', () => {
  const t = { kcal: 2400, protein_g: 160, carbs_g: 260, fat_g: 75 }
  expect(shiftMacros(t, 2200, false)).toEqual({ kcal: 2200, protein_g: 160, carbs_g: 210, fat_g: 75 })
  expect(shiftMacros({ ...t, carbs_g: 30, fat_g: 180 }, 2200, true)).toEqual({ kcal: 2200, protein_g: 160, carbs_g: 30, fat_g: 160 })
  expect(shiftMacros({ ...t, carbs_g: 60 }, 2200, false)).toMatchObject({ carbs_g: 50 })
  expect(shiftMacros({ kcal: 2000, protein_g: null }, 2100, false)).toEqual({ kcal: 2100, protein_g: null, carbs_g: null, fat_g: null })
})
it('rests two weeks after any decision', () => {
  const d = (ago: number, status = 'skipped') => [{ key: 'food-target', status, decided_at: daysAgo(ago) }]
  expect([foodRested([], NOW), foodRested(d(3), NOW), foodRested(d(15), NOW)]).toEqual([true, false, true])
})
it('answers in chat with the same check', () => {
  const ask = (text: string, s: CoachSnapshot) => ruleReply({ text, snapshot: s, history: [], lastTopic: null })
  for (const t of ['is my calorie target right?', 'why am I not gaining weight', 'am I eating enough', 'should I eat more', 'should I raise my calories']) expect(ask(t, eater()), t).toMatchObject({ topic: 'food_target', proposal: { key: 'food-target' } })
  expect(ask('am I eating enough', eater({ age: 15 }))).toMatchObject({ proposal: null, text: expect.stringMatching(/At your age/) })
})
