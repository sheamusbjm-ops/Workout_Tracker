// Built-in coach: plain rules over the post-workout check-ins and training logs.
// Runs on the device; no AI service. Kept behind one function so a smarter coach can replace it later.
import type { LiftFeel, WorkoutReview } from '../db/types'

export interface CoachTip {
  id: string
  tone: 'good' | 'heads-up' | 'idea'
  title: string
  body: string
}

export interface CoachInput {
  /** newest first */
  reviews: readonly (WorkoutReview & { started_at: number })[]
  exerciseNames: ReadonlyMap<number, string>
  /** muscles with fewer than 10 hard sets in each of the last 2 weeks, e.g. from muscleStats */
  lowVolumeMuscles?: readonly string[]
  now: number
}

const count = <T,>(xs: readonly T[], f: (x: T) => boolean) => xs.filter(f).length

export function coachTips({ reviews, exerciseNames, lowVolumeMuscles = [], now }: CoachInput): CoachTip[] {
  const tips: CoachTip[] = []
  const recent = reviews.filter((r) => now - r.started_at < 21 * 86_400_000).slice(0, 5)
  const last = recent[0]

  // Per-lift feel, newest first
  const feels = new Map<number, LiftFeel[]>()
  for (const r of recent) for (const [id, f] of Object.entries(r.lift_feel ?? {})) {
    const k = Number(id)
    feels.set(k, [...(feels.get(k) ?? []), f])
  }
  for (const [id, fs] of feels) {
    const name = exerciseNames.get(id) ?? 'This lift'
    if (fs[0] === 'pain') {
      tips.push({
        id: `pain-${id}`, tone: 'heads-up', title: `${name} hurt last time`,
        body: count(fs, (f) => f === 'pain') >= 2
          ? 'It has hurt more than once. Swap it for a similar movement for a couple of weeks, and get it checked if the pain sticks around.'
          : 'Next time drop the weight 10–20% and slow the reps down. If it still hurts, tap Swap and pick a similar movement.',
      })
    } else if (fs.length >= 2 && fs[0] === 'grind' && fs[1] === 'grind') {
      tips.push({ id: `grind-${id}`, tone: 'heads-up', title: `${name} has been a grind`,
        body: 'Two tough sessions in a row. Keep the same weight and own the reps, or take about 10% off for a week and build back up.' })
    } else if (fs.length >= 2 && fs[0] === 'easy' && fs[1] === 'easy') {
      tips.push({ id: `easy-${id}`, tone: 'idea', title: `Time to load ${name}`,
        body: 'It has felt easy twice running. Add a small jump in weight next session.' })
    }
  }

  const shortSleep = count(recent, (r) => r.sleep === 'lt5' || r.sleep === '5-6')
  if (shortSleep >= 2) tips.push({ id: 'sleep', tone: 'heads-up', title: 'Sleep is holding you back',
    body: `You slept under 7 hours before ${shortSleep} of your last ${recent.length} workouts. 7–9 hours is when most recovery and strength gains happen.` })

  const lowProtein = count(recent, (r) => r.protein === 'no')
  if (lowProtein >= 2) tips.push({ id: 'protein', tone: 'idea', title: 'Get your protein up',
    body: 'Aim for roughly 0.7–1 g per pound of bodyweight a day, spread over 3–4 meals. A shake after training makes it easy.' })

  const fastedTired = count(recent, (r) => r.fuel === 'fasted' && (r.energy ?? 3) <= 2)
  if (fastedTired >= 1) tips.push({ id: 'fuel', tone: 'idea', title: 'Eat something before you train',
    body: 'Your low-energy sessions were on an empty stomach. Try a snack with carbs 30–90 minutes before, like a banana or toast.' })

  const easyDays = count(recent, (r) => r.effort !== null && r.effort <= 5)
  if (recent.length >= 3 && easyDays >= 2) tips.push({ id: 'effort', tone: 'idea', title: 'Push a little closer to failure',
    body: 'Most of your recent sessions felt easy. For growth, finish most working sets with 1–3 reps left in the tank (RPE 7–9).' })

  const fried = count(recent, (r) => (r.effort ?? 0) >= 9 && (r.energy ?? 5) <= 2)
  if (fried >= 2) tips.push({ id: 'deload', tone: 'heads-up', title: 'Consider a lighter week',
    body: 'Several max-effort sessions with low energy. A deload week (half the sets, same weights) usually brings you back stronger.' })

  const packed = recent.filter((r) => r.crowd === 'packed')
  const quiet = recent.filter((r) => r.crowd === 'empty')
  if (packed.length >= 2) {
    const quietHour = quiet.length ? new Date(quiet[0].started_at).getHours() : null
    tips.push({ id: 'crowd', tone: 'idea', title: 'Beat the crowd',
      body: quietHour !== null
        ? `The gym was packed ${packed.length} times lately, but quiet when you went around ${fmtHour(quietHour)}. Try that time again.`
        : `The gym was packed ${packed.length} times lately around ${fmtHour(new Date(packed[0].started_at).getHours())}. Earlier mornings or late evenings are usually quieter.` })
  }

  for (const m of lowVolumeMuscles.slice(0, 2)) {
    tips.push({ id: `vol-${m}`, tone: 'idea', title: `${m} could use more work`,
      body: `Under 10 hard sets a week for ${m.toLowerCase()} lately. Add 2–4 sets spread over the week.` })
  }

  if (last && (last.energy ?? 0) >= 4 && (last.effort ?? 0) >= 7 && tips.length === 0) {
    tips.push({ id: 'good', tone: 'good', title: 'Great session',
      body: 'Good energy and a solid effort. Keep sleeping and eating like this and the numbers will keep climbing.' })
  }

  const order = { 'heads-up': 0, idea: 1, good: 2 }
  return tips.sort((a, b) => order[a.tone] - order[b.tone])
}

function fmtHour(h: number) {
  const ampm = h < 12 ? 'AM' : 'PM'
  return `${((h + 11) % 12) + 1} ${ampm}`
}
