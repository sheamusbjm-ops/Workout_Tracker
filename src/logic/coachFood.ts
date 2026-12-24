// Weekly food target check: compares the bodyweight trend with the goal and offers one small change at a time.
// Calories are health advice, so it is cautious on purpose. It never offers a number to anyone under 18 or whose age
// isn't known, never goes under the floor in targets.ts, and stays quiet when there are signs that numbers could hurt.
//
// Evidence behind the pace: gaining 0.25-0.5% of bodyweight a week (Helms 2023, PMC10620361: gaining faster mostly added
// fat), and losing 0.5-1% a week, the slow end keeping the most muscle (Ruiz-Castellano 2021, PMC8471721).
import type { ChangeProposal, Goal } from '../db/types'
import { fmtWeight, plural } from '../format'
import { DAY_MS, knownAdult, type CoachMacros, type CoachNutritionDay, type CoachSnapshot } from './coachData'
import { localDay } from './coachWeek'
import { addDays } from './day'
import { convert } from './progress'

export const FOOD_KEY = 'food-target'
export const MIN_DAYS = 14, MIN_FULL_DAYS = 8, MIN_WEIGH_INS = 5
/** Biggest gap below what holds their weight: 500 calories or 20%, as in targets.ts. */
const MAX_CUT = 500, MAX_CUT_SHARE = 0.2
const KCAL_PER_KG = 7700

/** Percent of bodyweight a week that suits each goal. Outside it, the target moves. null = never suggest that direction. */
const PACE: Record<Goal | 'none', { low: number; aim: number; high: number | null }> = {
  muscle: { low: 0.1, aim: 0.3, high: 0.5 },
  strength: { low: -0.25, aim: 0.1, high: 0.5 },
  recomp: { low: -0.5, aim: 0, high: 0.25 },
  fat_loss: { low: -1, aim: -0.6, high: -0.25 },
  health: { low: -0.5, aim: 0, high: null },
  none: { low: -0.5, aim: 0, high: null },
}

export type FoodStatus =
  /** nothing to say: no calorie target, or not an adult we know the age of */
  | 'none'
  | 'careful' | 'low-intake' | 'waiting' | 'off-target' | 'unclear' | 'steady' | 'limit' | 'change'
export interface FoodCheck { status: FoodStatus; title: string; text: string; proposal: ChangeProposal | null }

const none: FoodCheck = { status: 'none', title: '', text: '', proposal: null }
const say = (status: FoodStatus, title: string, text: string, proposal: ChangeProposal | null = null): FoodCheck => ({ status, title, text, proposal })
const avg = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const kcal = (n: number) => `${(Math.round(n / 10) * 10).toLocaleString('en-US')} calories`

export const CAREFUL_TEXT = "I'm leaving food numbers out of this. A doctor or dietitian who knows you is the right person to set them. Regular meals come first, and I'm here for your training, sleep and recovery."

/** Weight change per week with its standard error, both as a percent of bodyweight. */
function pace(points: readonly { date: number; kg: number }[]): { rate: number; error: number; kg: number } {
  const x = points.map((p) => p.date / DAY_MS), y = points.map((p) => p.kg)
  const mx = avg(x), my = avg(y)
  const spread = x.reduce((a, v) => a + (v - mx) ** 2, 0)
  const slope = x.reduce((a, v, i) => a + (v - mx) * (y[i] - my), 0) / spread
  const left = y.reduce((a, v, i) => a + (v - my - slope * (x[i] - mx)) ** 2, 0)
  return { rate: (slope * 700) / my, error: (Math.sqrt(left / (x.length - 2) / spread) * 700) / my, kg: my }
}

/** Move calories and let carbs take the change, so protein stays. Fat gives way only when carbs run out. */
export function shiftMacros(t: NonNullable<CoachNutritionDay['target']>, to: number, keto: boolean): Record<keyof CoachMacros, number | null> {
  const diff = to - t.kcal!
  const five = (n: number) => Math.max(0, Math.round(n / 5) * 5)
  let carbs = t.carbs_g ?? null, fat = t.fat_g ?? null
  if (carbs !== null && !keto) {
    const next = carbs + diff / 4
    if (next < 50 && fat !== null && diff < 0) { fat = five(fat + ((next - Math.min(carbs, 50)) * 4) / 9); carbs = Math.min(carbs, 50) } else carbs = five(next)
  } else if (fat !== null) fat = five(fat + diff / 9)
  return { kcal: to, protein_g: t.protein_g, carbs_g: carbs, fat_g: fat }
}

export function foodCheck(s: CoachSnapshot): FoodCheck {
  const today = localDay(s.now)
  const target = s.nutrition.findLast((d) => d.day <= today)?.target
  if (!s.food || !knownAdult(s.profile)) return none
  if (s.food.careful) return say('careful', 'Your food target', CAREFUL_TEXT)
  if (!target?.kcal || target.mode === 'off') return none
  const goal = target.kcal

  // Only what happened on this target counts, and today isn't over yet.
  const earliest = localDay(s.now - 28 * DAY_MS)
  // The same number saved again, by an undo for example, doesn't start the clock over.
  const changed = s.nutrition.findLast((d) => d.day < today && d.target?.kcal !== goal)?.day
  const since = changed && changed >= earliest ? addDays(changed, 1) : earliest
  const start = new Date(`${since}T00:00`).getTime()
  const days = Math.round((new Date(`${today}T00:00`).getTime() - start) / DAY_MS)
  const logged = s.nutrition.filter((d) => d.day >= since && d.day < today && d.entry_count > 0)
  const full = logged.filter((d) => !d.looks_partial)
  const weighIns = s.bodyweights.filter((b) => b.date >= start && b.date <= s.now).map((b) => ({ date: b.date, kg: convert(b.weight, b.unit, 'kg') }))
  const span = weighIns.length > 1 ? (weighIns.at(-1)!.date - weighIns[0].date) / DAY_MS : 0
  const eaten = full.length > 0 ? avg(full.map((d) => d.totals.kcal)) : 0

  if (full.length >= 5 && eaten < (s.food.floor ?? 1200) * 0.85) {
    return say('low-intake', 'Eat up to your target first', "Your log shows a lot less food than your body needs, even at rest. If some meals just weren't logged, ignore this. If the log is right, bring it up to your target. If eating more feels hard or stressful, that's worth talking over with a doctor or dietitian.")
  }
  if (days < MIN_DAYS || full.length < MIN_FULL_DAYS || weighIns.length < MIN_WEIGH_INS || span < 10) {
    const need = [
      days < MIN_DAYS && `${plural(MIN_DAYS - days, 'more day')} on this target`,
      full.length < MIN_FULL_DAYS && `${plural(MIN_FULL_DAYS - full.length, 'more fully logged day')}`,
      weighIns.length < MIN_WEIGH_INS ? plural(MIN_WEIGH_INS - weighIns.length, 'more weigh-in') : span < 10 && 'weigh-ins spread over at least 10 days',
    ].filter((x) => x !== false)
    return say('waiting', 'Too early to call', `I won't guess at your calories. To judge this target I still need ${need.length > 1 ? `${need.slice(0, -1).join(', ')} and ${need.at(-1)}` : need[0]}.`)
  }

  const want = PACE[s.profile.goal ?? 'none']
  const { rate, error, kg } = pace(weighIns)
  const unit = s.profile.unit
  const perWeek = convert((Math.abs(rate) * kg) / 100, 'kg', unit)
  const moving = Math.abs(rate) < 0.1 ? 'Your weight is holding steady' : `You're ${rate > 0 ? 'gaining' : 'losing'} about ${fmtWeight(Math.round(perWeek * 10) / 10)} ${unit} a week`
  const ate = `${kcal(eaten)} a day over ${plural(full.length, 'full day')}`
  const tooFast = rate < want.low, tooHigh = want.high !== null && rate > want.high
  const jumpy = say('unclear', 'Give it another week', `${moving}, but your weigh-ins jump around too much to be sure. That's normal: water and salt do it. Keep ${kcal(goal)} and weigh in on a few mornings.`)
  if (!tooFast && !tooHigh) return error > 0.4 ? jumpy : say('steady', 'Keep your target', `${moving}, eating ${ate}. That's the right pace for your goal, so ${kcal(goal)} stays.`)

  if (eaten < goal * 0.9 && tooFast) {
    return say('off-target', 'Hit your target first', `${moving}. You averaged ${ate}, and your target is ${goal.toLocaleString('en-US')}. Eat up to it for two weeks before we change anything.${rate < -1 ? " If you aren't trying to lose weight, see a doctor." : ''}`)
  }
  if (eaten > goal * 1.1 && tooHigh) {
    return say('off-target', 'Same target for now', `${moving}. You averaged ${ate} and your target is ${goal.toLocaleString('en-US')}, so the target hasn't had a fair test. Lowering it would only make it harder to hit. Get closer to it for two weeks, or raise it if it feels too tight.`)
  }
  const edge = tooFast ? want.low : want.high!
  if (Math.abs(rate - edge) < error) return jumpy

  // One small step toward the right pace. The next one waits two weeks.
  const gap = (Math.abs(want.aim - rate) / 100) * kg * KCAL_PER_KG / 7
  const step = Math.min(200, Math.max(100, Math.round(gap / 50) * 50))
  if (tooFast) {
    const to = Math.min(7000, goal + step)
    const doctor = rate < -1 ? " If you aren't trying to lose weight, see a doctor." : ''
    const why = s.profile.goal === 'muscle' ? 'Building muscle goes better with a slow gain, about 0.25 to 0.5% of your bodyweight a week.'
      : s.profile.goal === 'fat_loss' ? 'Over 1% of your bodyweight a week costs muscle.' : 'That\'s faster than your goal needs.'
    return offer(s, target, to, `${moving}, eating ${ate}. ${why} ${to - goal} more a day is about ${to - goal > 125 ? 'a banana and a slice of toast' : 'a banana'}.${doctor}`)
  }
  const holds = eaten - (rate / 100) * kg * KCAL_PER_KG / 7
  const least = Math.max(s.food.floor ?? Infinity, holds - Math.min(MAX_CUT, holds * MAX_CUT_SHARE))
  const to = goal - step
  if (s.food.light) return say('limit', 'Keep your target', `${moving}, eating ${ate}. I wouldn't eat less than this. If you still want to, plan it with a doctor or dietitian first.`)
  if (to < least) {
    const why = s.food.floor === null ? "I need your height in your profile before I'd suggest less food." : "I won't go lower than this. Eating less would cost you muscle, energy and sleep."
    return say('limit', 'Keep your target', `${moving}, eating ${ate}. ${why}${s.food.floor === null ? '' : ' A daily walk helps more, and if you want to go further, plan it with a dietitian.'}`)
  }
  const why = s.profile.goal === 'fat_loss' ? 'A steady loss is about 0.5% of your bodyweight a week, slow enough to keep your muscle.' : 'Gaining faster than this mostly adds fat, not muscle.'
  return offer(s, target, to, `${moving}, eating ${ate}. ${why} ${goal - to} less a day is a small step. Protein stays where it is.`)
}

function offer(s: CoachSnapshot, t: NonNullable<CoachNutritionDay['target']>, kcalTo: number, reason: string): FoodCheck {
  const from = { kcal: t.kcal, protein_g: t.protein_g, carbs_g: t.carbs_g ?? null, fat_g: t.fat_g ?? null }
  const title = `${kcalTo > t.kcal! ? 'Raise' : 'Lower'} your target from ${t.kcal!.toLocaleString('en-US')} to ${kcalTo.toLocaleString('en-US')} calories`
  return say('change', title, reason, {
    key: FOOD_KEY, title, reason,
    change: { kind: 'food', from, to: shiftMacros(t, kcalTo, s.profile.diet === 'keto'), mode: t.mode === 'auto' ? 'auto' : 'manual', imported: s.bodyweights.some((b) => b.imported) },
  })
}

/** Two weeks between ideas about food, whatever was decided. */
export function foodRested(decisions: readonly { key: string; status: string; decided_at: number | null }[], now: number): boolean {
  return !decisions.some((d) => d.key === FOOD_KEY && d.status !== 'proposed' && (d.decided_at ?? 0) > now - MIN_DAYS * DAY_MS)
}
