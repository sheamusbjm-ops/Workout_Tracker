// The weekly summary: what the log shows, what it can't show, and what to do next. Pure rules over a snapshot.
import { fmtWeight, plural } from '../format'
import { addWeeks, DAY_MS, inLightWeek, isMinor, listWords, round1, type CoachSnapshot } from './coachData'
import { attendance, lowMuscles, muscleName, WEEKLY_SETS_GOAL } from './coachChanges'
import { dropOff, liftPoints, muscleWeeks, newBest, workingSets, workoutsPerWeek } from './coachLifts'
import { fmtMinutes, healthRead } from './health'
import { convert } from './progress'

export interface WeekPoint { tone: 'good' | 'heads-up' | 'info'; text: string }
export type SectionId = 'training' | 'strength' | 'muscles' | 'recovery' | 'bodyweight' | 'nutrition'
export interface WeekSection { id: SectionId; title: string; points: WeekPoint[] }

export interface WeekSummary {
  week: number
  /** last instant covered: the end of the week, or now if it isn't over */
  end: number
  partial: boolean
  headline: string
  stats: { workouts: number; sets: number; minutes: number; bests: number }
  sections: WeekSection[]
  /** what the coach had no data for, and how to change that */
  unseen: string[]
  /** habits for next week; routine changes are separate */
  focus: string[]
}

const avg = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

export interface WeightTrend { latest: number; perWeek: number; percentPerWeek: number; days: number }

/** Bodyweight change per week over up to four weeks. Needs three weigh-ins spread over at least ten days. */
export function weightTrend(s: CoachSnapshot, until: number): WeightTrend | null {
  const ws = s.bodyweights.filter((b) => b.date < until && b.date >= until - 28 * DAY_MS)
    .map((b) => ({ d: b.date / DAY_MS, w: convert(b.weight, b.unit, s.profile.unit) }))
  if (ws.length < 3) return null
  const days = ws[ws.length - 1].d - ws[0].d
  if (days < 10) return null
  // least-squares slope, so one odd weigh-in doesn't decide it
  const md = avg(ws.map((x) => x.d)), mw = avg(ws.map((x) => x.w))
  const slope = ws.reduce((a, x) => a + (x.d - md) * (x.w - mw), 0) / ws.reduce((a, x) => a + (x.d - md) ** 2, 0)
  return { latest: round1(ws[ws.length - 1].w), perWeek: round1(slope * 7), percentPerWeek: (slope * 7 * 100) / mw, days: Math.round(days) }
}

export interface NutritionRead { days: number; protein: number; proteinTarget: number | null; kcal: number; kcalTarget: number | null }

/** Averages over fully logged days. Null under three days: too little to say anything. */
export function nutritionRead(s: CoachSnapshot, from: string, to: string): NutritionRead | null {
  const days = s.nutrition.filter((d) => d.day >= from && d.day <= to && d.entry_count > 0 && !d.looks_partial)
  if (days.length < 3) return null
  const target = days[days.length - 1].target
  return {
    days: days.length,
    protein: Math.round(avg(days.map((d) => d.totals.protein_g))), proteinTarget: target?.protein_g ?? null,
    kcal: Math.round(avg(days.map((d) => d.totals.kcal)) / 10) * 10, kcalTarget: target?.kcal ?? null,
  }
}

export function localDay(ts: number): string {
  const d = new Date(ts)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function weekSummary(s: CoachSnapshot, week: number): WeekSummary {
  const weekEnd = addWeeks(week, 1)
  const partial = weekEnd > s.now
  const end = Math.min(weekEnd, s.now)
  const sections: WeekSection[] = []
  const unseen: string[] = []
  const focus: string[] = []
  const add = (id: SectionId, title: string, points: WeekPoint[]) => { if (points.length > 0) sections.push({ id, title, points }) }
  const within = (t: number) => t >= week && t < end

  // Training
  const workouts = s.workouts.filter((w) => within(w.date))
  const minutes = Math.round(workouts.reduce((a, w) => a + Math.max(0, w.endedAt - w.date), 0) / 60_000)
  let sets = 0
  for (const sessions of s.sessions.values()) for (const x of sessions) if (within(x.date)) sets += workingSets(x).length
  const light = workouts.length > 0 && workouts.every((w) => inLightWeek(s, w.date))
  const goal = s.profile.training_days
  const training: WeekPoint[] = []
  if (goal !== null && !partial) {
    training.push(workouts.length >= goal
      ? { tone: 'good', text: `You trained ${plural(workouts.length, 'time')}. Your goal is ${goal}.` }
      : { tone: 'heads-up', text: `You trained ${workouts.length} of the ${plural(goal, 'day')} you planned.` })
  }
  const before = workoutsPerWeek(s, addWeeks(week, -1), 4)
  if (!partial && s.workouts.length > 0 && s.workouts[0].date < addWeeks(week, -3)) {
    const usual = round1(avg(before))
    if (usual > 0) training.push({ tone: 'info', text: `${plural(workouts.length, 'workout')}. Over the 4 weeks before, you averaged ${usual}.` })
  }
  if (light) training.push({ tone: 'info', text: 'This was a light week, so lower numbers are the point.' })
  add('training', 'Training', training)

  // Strength
  const bests: WeekPoint[] = []
  const drops: string[] = []
  for (const [id, ex] of s.exercises) {
    if (!s.sessions.has(id)) continue
    const points = liftPoints(s, id, end)
    const best = newBest(points, week, end)
    if (best) bests.push({ tone: 'good', text: `${ex.name}: new best, ${fmtWeight(best.weight)} ${best.unit} for ${plural(best.reps, 'rep')}.` })
    else if (!light && dropOff(points, week, end) !== null) drops.push(ex.name)
  }
  const strength = bests.slice(0, 4)
  if (bests.length > 4) strength.push({ tone: 'good', text: `And ${bests.length - 4} more new bests.` })
  if (drops.length > 0) {
    strength.push({ tone: 'heads-up', text: `${listWords(drops.slice(0, 3))}${drops.length > 3 ? ` and ${drops.length - 3} more` : ''} came in at least 5% under your recent best. One off week is normal.` })
  }
  add('strength', 'Strength', strength)
  if (workouts.length > 0 && [...s.exercises.values()].some((e) => e.equipment === 'cable' && !e.isAssisted
    && s.sessions.get(e.id)?.some((x) => within(x.date) && x.variant === null))) {
    unseen.push('Strength on cable lifts. Stacks differ between machines, so tap "Tag machine" in a workout and I can compare them.')
  }

  // Muscles
  const muscles: WeekPoint[] = []
  const byMuscle = muscleWeeks(s, week, 1)
  const top = [...byMuscle].map(([m, w]) => ({ m, n: w[0] })).sort((a, b) => b.n - a.n)
  if (top.length > 0) {
    muscles.push({ tone: 'info', text: `Most work went to ${listWords(top.slice(0, 3).map((t) => `${muscleName(t.m)} (${round1(t.n)} sets)`))}.` })
  }
  if (!partial && !light && workouts.length > 0) {
    const low = lowMuscles(s, week)
    if (low.length > 0) {
      muscles.push({ tone: 'heads-up', text: `Under the ${WEEKLY_SETS_GOAL} sets a week that suit growth, on average over 4 weeks: ${listWords(low.slice(0, 4).map((l) => `${muscleName(l.muscle)} (${l.average})`))}.` })
    }
  }
  add('muscles', 'Muscles', muscles)

  // Recovery, from check-ins
  const reviews = s.reviews.filter((r) => within(r.started_at))
  const recovery: WeekPoint[] = []
  const slept = reviews.filter((r) => r.sleep !== null)
  const short = slept.filter((r) => r.sleep === 'lt5' || r.sleep === '5-6').length
  if (short >= 2) {
    recovery.push({ tone: 'heads-up', text: `Under 7 hours of sleep before ${short} of ${slept.length} workouts.` })
    focus.push('Get 7 or more hours of sleep the night before you train.')
  } else if (slept.length >= 2 && short === 0) recovery.push({ tone: 'good', text: `7 or more hours of sleep before all ${slept.length} workouts you checked in on.` })
  const from = localDay(week), to = localDay(end - 1)
  const nights = healthRead(s.health, 'sleep_min', from, to)
  if (nights) {
    const enough = isMinor(s.profile) ? 480 : 420
    const low = nights.average < enough
    recovery.push({ tone: low ? 'heads-up' : 'good', text: `You slept ${fmtMinutes(nights.average)} a night on average, over ${nights.days} nights in Apple Health.` })
    if (low && short < 2) focus.push(`Aim for ${enough / 60} or more hours of sleep. Going to bed 30 minutes earlier is a good start.`)
  }
  const rhr = healthRead(s.health, 'resting_hr', from, to)
  if (rhr?.usual && rhr.average - rhr.usual >= 5) {
    recovery.push({ tone: 'heads-up', text: `Resting heart rate averaged ${rhr.average}, about ${rhr.average - rhr.usual} above your usual. Short sleep, stress, alcohol or getting sick can all do that, so go easier if you feel run down. If it stays high or you feel unwell, check with a doctor.` })
  }
  const energy = reviews.flatMap((r) => (r.energy === null ? [] : [r.energy]))
  if (energy.length >= 2) {
    const e = avg(energy)
    recovery.push(e <= 2.3 ? { tone: 'heads-up', text: 'Energy was low in most check-ins.' }
      : e >= 3.7 ? { tone: 'good', text: 'Energy was good in most check-ins.' } : { tone: 'info', text: 'Energy was about average.' })
  }
  const pain = reviews.filter((r) => r.pain === 'yes').length
  const hurt = new Set(reviews.flatMap((r) => Object.entries(r.lift_feel ?? {}).filter(([, f]) => f === 'pain').map(([id]) => Number(id))))
  if (pain > 0 || hurt.size > 0) {
    const names = [...hurt].flatMap((id) => s.exercises.get(id)?.name ?? [])
    recovery.push({ tone: 'heads-up', text: `You reported pain${names.length ? ` on ${listWords(names)}` : ''}. Pain that lasts, gets worse or shows up at rest is one for a doctor or physical therapist.` })
  }
  add('recovery', 'Recovery', recovery)
  if (workouts.length > 0 && reviews.length < 2) {
    unseen.push(`${nights ? 'Energy' : 'Sleep, energy'} and soreness. ${reviews.length === 0 ? 'No check-ins' : 'Only one check-in'} this week. It takes 20 seconds after a workout.`)
  }

  // Bodyweight
  const body: WeekPoint[] = []
  const trend = weightTrend(s, end)
  if (trend && s.bodyweights.some((b) => within(b.date))) {
    const unit = s.profile.unit
    const flat = Math.abs(trend.percentPerWeek) < 0.15
    const text = flat ? `Steady around ${trend.latest} ${unit}.`
      : `${trend.latest} ${unit}, ${trend.perWeek > 0 ? 'up' : 'down'} about ${Math.abs(trend.perWeek)} ${unit} a week.`
    if (trend.percentPerWeek < -1) {
      body.push({ tone: 'heads-up', text: `${text} That is more than 1% of your bodyweight a week, which makes it harder to keep muscle. Eat a bit more${isMinor(s.profile) ? ', and talk to a parent or doctor if you are not trying to lose weight' : ', and see a doctor if you are not trying to lose weight'}.` })
    } else if (s.profile.goal === 'muscle' && flat && trend.days >= 18) {
      body.push({ tone: 'info', text: `${text} To build muscle faster, a slow gain helps.` })
    } else body.push({ tone: 'info', text })
  } else unseen.push('Bodyweight trend. Log your weight two or three mornings a week under Progress.')
  add('bodyweight', 'Bodyweight', body)

  // Nutrition
  if (s.nutrition.some((d) => within(new Date(`${d.day}T12:00`).getTime()) && d.entry_count > 0)) {
    const n = nutritionRead(s, localDay(week), localDay(end - 1))
    if (!n) unseen.push('Nutrition. I need at least 3 fully logged days to say anything useful.')
    else {
      const points: WeekPoint[] = []
      if (n.proteinTarget) {
        const ok = n.protein >= n.proteinTarget * 0.9
        points.push({ tone: ok ? 'good' : 'heads-up', text: `Protein averaged ${n.protein} g a day over ${n.days} logged days. Your target is ${n.proteinTarget} g.` })
        if (!ok) focus.push(`Add about ${Math.round((n.proteinTarget - n.protein) / 5) * 5} g of protein a day, for example with one more serving at breakfast.`)
      } else points.push({ tone: 'info', text: `Protein averaged ${n.protein} g a day over ${n.days} logged days.` })
      if (n.kcalTarget && !isMinor(s.profile) && !s.food?.careful) {
        const off = n.kcal - n.kcalTarget
        points.push({ tone: 'info', text: Math.abs(off) <= n.kcalTarget * 0.07 ? `Calories were on target at about ${n.kcal} a day.`
          : `Calories averaged ${n.kcal} a day, ${Math.abs(off)} ${off > 0 ? 'over' : 'under'} your target.` })
      }
      add('nutrition', 'Nutrition', points)
    }
  } else if (workouts.length > 0) unseen.push('Nutrition. Log your meals under Food and I can check your protein.')

  const att = partial ? null : attendance(s, week)
  if (att?.short) {
    focus.unshift(s.profile.training_days !== null
      ? `You averaged ${plural(att.average, 'workout')} a week against a goal of ${att.goal}. Showing up more will do more than any change to your routine. Pick your days now.`
      : `You averaged ${plural(att.average, 'workout')} a week. Two or more a week is where steady progress starts, so pick your days now.`)
  }

  return {
    week, end, partial, sections, unseen, focus: focus.slice(0, 3),
    stats: { workouts: workouts.length, sets, minutes, bests: bests.length },
    headline: headline(workouts.length, bests.length, drops.length, light, partial, before),
  }
}

function headline(n: number, bests: number, drops: number, light: boolean, partial: boolean, before: readonly number[]): string {
  if (n === 0) return partial ? 'Nothing logged yet this week.' : 'No workouts logged.'
  if (light) return 'A light week, as planned.'
  if (bests > 0) return `${plural(bests, 'new best')} in ${plural(n, 'workout')}.`
  if (partial) return `${plural(n, 'workout')} so far.`
  if (drops >= 2) return 'A tougher week than usual.'
  const usual = avg(before)
  if (usual > 0 && n < usual * 0.6) return 'A quieter week than usual.'
  return `${plural(n, 'workout')} in the book.`
}
