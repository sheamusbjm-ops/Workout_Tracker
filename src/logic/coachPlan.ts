// Training plans of several weeks: building one from the log, working out what each lift should be next, and
// checking how it is going. Pure rules over a snapshot. Every number comes with the reason for it.
//
// What the rules rest on: about 10 hard sets per muscle a week, each muscle twice a week, heavier loads for
// strength, and no gain from complicated periodization (ACSM 2026). Light weeks are planned but movable, because
// a fixed week off hasn't been shown to help by itself (Coleman 2024) and coaches mostly go by signs of fatigue.
import type { ChangeProposal, Goal, PlanChange, Unit } from '../db/types'
import type { Muscle } from '../db/muscles'
import { fmtWeight, plural } from '../format'
import { attendance, fatigueSigns, LIGHT_WEEK, muscleName, WEEKLY_SETS_GOAL } from './coachChanges'
import { addDays, DAY_MS, isMinor, lastFullWeek, listWords, round1, type CoachExercise, type CoachPlan, type CoachSession, type CoachSnapshot, type RoutineRow } from './coachData'
import { currentSets, lastSessionFor, liftPoints, stall, workingSets } from './coachLifts'
import { progressionHint } from './progression'
import { convert } from './progress'
import { weekStart } from './volume'

export const PLAN_LENGTHS = [4, 6, 8, 12] as const
export const MIN_WEEKS = 4, MAX_WEEKS = 12
const MAX_SETS = 5
export const PLAN_GOALS: Record<Goal, string> = {
  muscle: 'Build muscle', strength: 'Get stronger', fat_loss: 'Lose fat, keep muscle', recomp: 'Build muscle, lose fat', health: 'Stay healthy',
}

// ---- Building a plan ----

/** Muscles to be careful with for each area in the profile. */
const AREA: Record<string, readonly string[]> = {
  neck: ['traps'], shoulder: ['chest', 'front_delts', 'side_delts', 'rear_delts'], elbow: ['biceps', 'triceps', 'forearms'],
  wrist: ['forearms', 'biceps'], 'upper back': ['upper_back', 'lats', 'traps'], 'lower back': ['lower_back', 'hamstrings', 'quads', 'glutes'],
  hip: ['glutes', 'hamstrings', 'quads', 'adductors', 'abductors'], knee: ['quads', 'hamstrings'], ankle: ['calves', 'quads'],
}
function carefulWith(s: CoachSnapshot): Set<string> {
  return new Set((s.profile.injuries ?? []).flatMap((a) => AREA[a.toLowerCase()] ?? []))
}
const touches = (e: CoachExercise, muscles: ReadonlySet<string>) => muscles.has(e.primary) || e.secondary.some((m) => muscles.has(m))

/** Muscles a plan can bring up without being asked. */
const GROWTH: readonly Muscle[] = ['chest', 'lats', 'upper_back', 'quads', 'hamstrings', 'glutes', 'side_delts', 'biceps', 'triceps']

/** Hard sets a week each muscle gets from the routine at `perWeek` workouts, counting helpers the way the app does. */
export function routineVolume(s: CoachSnapshot, perWeek: number): Map<string, number> {
  const out = new Map<string, number>()
  const rounds = s.routine.length === 0 ? 0 : perWeek / s.routine.length
  for (const day of s.routine) for (const row of day.rows) {
    const e = s.exercises.get(row.exerciseId)
    if (!e?.primary || e.isCardio) continue
    const n = currentSets(s, day.id, row) * rounds
    out.set(e.primary, (out.get(e.primary) ?? 0) + n)
    for (const m of e.secondary) if (m !== e.primary) out.set(m, (out.get(m) ?? 0) + n * s.secondaryWeight)
  }
  return out
}

/** How many of a week's workouts train a muscle as the main one. */
export function timesAWeek(s: CoachSnapshot, muscle: string, perWeek: number): number {
  const days = s.routine.filter((d) => d.rows.some((r) => s.exercises.get(r.exerciseId)?.primary === muscle)).length
  return s.routine.length === 0 ? 0 : round1((days * perWeek) / s.routine.length)
}

/** Light weeks spread through the plan, never first or last. None for short plans or people just starting. */
export function lightWeeksFor(weeks: number, beginner: boolean): number[] {
  const n = beginner || weeks < 6 ? 0 : weeks <= 10 ? 1 : 2
  return Array.from({ length: n }, (_, i) => Math.round(((i + 1) * (weeks + 1)) / (n + 1)))
}

export interface PlanOptions { goal?: Goal; weeks?: number; perWeek?: number; focus?: readonly string[] }
/** `why` explains the choices; `heads` are things the person should know or may want to fix. */
export interface PlanDraft { plan: PlanChange; why: string[]; heads: string[] }

/** Workouts a week they can be expected to manage: their goal, but no more than one above what they really do. */
export function realisticDays(s: CoachSnapshot): { days: number; average: number | null; wanted: number | null } {
  const att = attendance(s, lastFullWeek(s.now))
  const wanted = s.profile.training_days
  const usual = att ? Math.max(1, Math.round(att.average)) : null
  const days = wanted === null ? Math.max(2, usual ?? 3) : usual === null ? wanted : Math.min(wanted, Math.max(2, usual + 1))
  return { days: Math.min(6, days), average: att?.average ?? null, wanted }
}

/** Under 18 there is no fat-loss plan: the same training, aimed at getting stronger and healthier. */
function safeGoal(s: CoachSnapshot, goal: Goal): Goal {
  if (goal !== 'fat_loss' && goal !== 'recomp') return goal
  if (isMinor(s.profile)) return goal === 'recomp' ? 'muscle' : 'health'
  return goal
}

export function buildPlan(s: CoachSnapshot, o: PlanOptions = {}): PlanDraft | null {
  if (!s.routine.some((d) => d.rows.length > 0)) return null
  const goal = safeGoal(s, o.goal ?? s.profile.goal ?? 'muscle')
  const weeks = Math.min(MAX_WEEKS, Math.max(MIN_WEEKS, Math.round(o.weeks ?? 8)))
  const real = realisticDays(s)
  const perWeek = o.perWeek ?? real.days
  const beginner = s.profile.experience === 'beginner'
  const light = lightWeeksFor(weeks, beginner)
  const careful = carefulWith(s)
  const why: string[] = [], heads: string[] = []

  why.push('Every lift follows one rule: add reps until all sets reach the top of the range, then add weight. Studies find that fancier schedules don\'t reliably beat steady progress.')

  // Days
  if (o.perWeek === undefined && real.wanted !== null && real.average !== null && perWeek < real.wanted) {
    why.push(`${plural(perWeek, 'workout')} a week. You want ${real.wanted}, but you've averaged ${real.average}, so I set a number you can hit. We can raise it once you do.`)
  } else if (real.average !== null) why.push(`${plural(perWeek, 'workout')} a week. You've averaged ${real.average} over the last month.`)

  // Heavier main lifts for strength
  const ranges: PlanChange['ranges'] = []
  if (goal === 'strength' && !beginner && !isMinor(s.profile)) {
    const seen = new Set<number>()
    // A plan before this one may still have its heavier ranges in the routine. Look past them.
    const usual = (r: RoutineRow): RoutineRow => {
      const was = s.plan?.ranges.find((x) => x.rowId === r.rowId && x.to[0] === r.repMin && x.to[1] === r.repMax)
      return was ? { ...r, repMin: was.from[0], repMax: was.from[1] } : r
    }
    for (const day of s.routine) {
      const row = day.rows.map(usual).find((r) => {
        const e = s.exercises.get(r.exerciseId)
        return e?.equipment === 'barbell' && e.secondary.length > 0 && !seen.has(e.id) && !touches(e, careful) && r.repMax > 6
          && (s.sessions.get(e.id)?.length ?? 0) >= 3
      })
      if (!row) continue
      seen.add(row.exerciseId)
      ranges.push({ rowId: row.rowId, exerciseId: row.exerciseId, from: [row.repMin, row.repMax], to: [4, 6] })
    }
    if (ranges.length > 0) why.push(`Sets of 4 to 6 on ${listWords(ranges.map((r) => s.exercises.get(r.exerciseId)!.name))}. Strength grows best with heavier weights. Your other lifts keep their reps.`)
    else heads.push('I only move barbell lifts you have done at least three times to heavier sets, and I don\'t see one yet. Log a few more sessions and ask me again.')
  }

  // Extra sets where they are needed
  const volume = routineVolume(s, perWeek)
  const vol = (m: string) => round1(volume.get(m) ?? 0)
  const chosen = [...(o.focus ?? [])]
  const missing = attendance(s, lastFullWeek(s.now))?.short ?? false
  const autoOk = (goal === 'muscle' || goal === 'recomp' || goal === 'strength') && !missing && s.workouts.length >= 4
  const low = GROWTH.filter((m) => vol(m) < WEEKLY_SETS_GOAL - 1).sort((a, b) => vol(a) - vol(b))
  const slots = (m: string) => s.routine.flatMap((day) => day.rows.filter((r) => {
    const e = s.exercises.get(r.exerciseId)
    return e?.primary === m && !e.isCardio
  }).map((row) => ({ day, row, n: currentSets(s, day.id, row) }))).sort((a, b) => a.n - b.n)
  const focus = (chosen.length > 0 ? chosen : autoOk ? low.filter((m) => !careful.has(m) && slots(m).some((x) => x.n < MAX_SETS)).slice(0, beginner ? 1 : 2) : [])
  const adds: PlanChange['adds'] = []
  const second = light.includes(4) ? 5 : 4
  for (const m of focus) {
    if (careful.has(m)) { heads.push(`You asked for more ${muscleName(m)}, but you also told me about your ${listWords(areasFor(s, m))}. I left that work as it is. Add to it only if it feels fine.`); continue }
    const free = slots(m).filter((x) => x.n < MAX_SETS)
    if (slots(m).length === 0) { heads.push(`Nothing in your routine trains your ${muscleName(m)} directly, so I have no lift to add sets to. Ask me "do I train ${muscleName(m)} enough?" and I can suggest one.`); continue }
    const times = perWeek / s.routine.length
    const want = chosen.length > 0 ? 2 : vol(m) + times < WEEKLY_SETS_GOAL ? 2 : 1
    for (let i = 0; i < want && free.length > 0; i++) {
      const x = free[i % free.length]
      const already = adds.filter((a) => a.rowId === x.row.rowId).length
      if (x.n + already >= MAX_SETS) break
      adds.push({ rowId: x.row.rowId, dayId: x.day.id, exerciseId: x.row.exerciseId, muscle: m, week: i === 0 ? 2 : second, from: x.n + already, to: x.n + already + 1 })
    }
    if (adds.some((a) => a.muscle === m)) {
      why.push(`More ${muscleName(m)} work. ${chosen.length > 0 ? 'You asked for it, and at' : 'At'} ${plural(perWeek, 'workout')} a week your routine gives ${muscleName(m)} about ${vol(m)} hard sets. ${vol(m) < WEEKLY_SETS_GOAL ? `Around ${WEEKLY_SETS_GOAL} is a good target for growth` : 'A little more can still help'}, so I add one set at a time.`)
    }
  }
  if (chosen.length === 0 && missing) why.push('No extra sets for now. Getting to the gym more often will do more than longer workouts.')
  if (chosen.length === 0 && goal === 'fat_loss') why.push('No extra sets. When you eat less you recover less, so the job is to keep your weights up while the fat comes off.')

  // Light weeks
  if (light.length > 0) why.push(`A lighter ${light.length === 1 ? `week ${light[0]}` : `week in weeks ${listWords(light.map(String))}`}, to let tiredness fade. It isn't fixed: if your log says you don't need it, or need it sooner, I'll offer to move it.`)
  else why.push(beginner ? 'No light week planned. Your weights are still light enough to recover from. If you get run down, I\'ll suggest one.' : 'No light week planned, because the plan is short. If you get run down, I\'ll suggest one.')

  // Things to know
  const main = GROWTH.filter((m) => slots(m).length > 0)
  const once = main.filter((m) => timesAWeek(s, m, perWeek) < 1.5)
  if (main.length > 0 && once.length >= main.length / 2) {
    heads.push(`At ${plural(perWeek, 'workout')} a week, your ${s.routine.length}-day split trains most muscles about once a week. Twice is better. ${perWeek <= 3 ? 'A full-body split' : 'An upper and lower split'} would fit your days better, if you're open to changing it.`)
  }
  if (careful.size > 0) heads.push(`You told me about your ${listWords((s.profile.injuries ?? []).map((x) => x.toLowerCase()))}. I won't add sets or go heavier than usual there. If something hurts, stop that lift and tell me in the check-in.`)
  if (goal === 'fat_loss' || goal === 'recomp') {
    heads.push(s.profile.age === null ? 'Add your age to your profile and I can set safe food targets to go with this.' : 'What you eat decides how much fat you lose. Check your targets under Food.')
  }

  return {
    plan: { kind: 'plan', goal, weeks, perWeek, light, focus: focus.filter((m) => adds.some((a) => a.muscle === m)), adds, ranges, from: null, until: null },
    why, heads,
  }
}

function areasFor(s: CoachSnapshot, muscle: string): string[] {
  return (s.profile.injuries ?? []).filter((a) => AREA[a.toLowerCase()]?.includes(muscle)).map((a) => a.toLowerCase())
}

export function planTitle(p: PlanChange): string {
  return `${p.weeks}-week plan: ${PLAN_GOALS[p.goal].toLowerCase()}`
}

export function planProposal(d: PlanDraft, s: CoachSnapshot): ChangeProposal {
  const { plan: p } = d
  const parts = [`${plural(p.perWeek, 'workout')} a week, using your own routine.`]
  if (p.ranges.length > 0) parts.push(`Heavier sets on ${listWords(p.ranges.map((r) => s.exercises.get(r.exerciseId)?.name ?? 'your main lift'))}.`)
  if (p.focus.length > 0) parts.push(`Extra sets for ${listWords(p.focus.map(muscleName))}.`)
  if (p.light.length > 0) parts.push(p.light.length === 1 ? `Week ${p.light[0]} is lighter.` : `Weeks ${listWords(p.light.map(String))} are lighter.`)
  parts.push('I fill in your weights and reps each workout and say why. You can change any of them.')
  return { key: 'plan', title: planTitle(p), reason: parts.join(' '), change: p }
}

// ---- Weeks ----

export const weekFrom = (p: CoachPlan, week: number) => addDays(p.from, 7 * (week - 1))

export type PlanState = 'none' | 'running' | 'finished'
export function planState(s: CoachSnapshot): PlanState {
  if (!s.plan || s.now < s.plan.from) return 'none'
  return s.now < s.plan.until ? 'running' : 'finished'
}
export function runningPlan(s: CoachSnapshot): CoachPlan | null {
  return planState(s) === 'running' ? s.plan! : null
}

/** Week of the plan at an instant, from 1. */
export function planWeek(p: CoachPlan, at: number): number {
  let w = 1
  while (w < p.weeks && at >= weekFrom(p, w + 1)) w++
  return w
}

/** Workouts finished in each week of the plan so far, the current one last. */
export function planWorkouts(s: CoachSnapshot, p: CoachPlan): number[] {
  const end = Math.min(s.now, p.until - 1)
  return Array.from({ length: planWeek(p, end) }, (_, i) => {
    const a = weekFrom(p, i + 1), b = Math.min(weekFrom(p, i + 2), p.until)
    return s.workouts.filter((w) => w.date >= a && w.date < b).length
  })
}

export interface WeekPlan { week: number; kind: 'build' | 'light'; title: string; detail: string }
export function weekPlans(p: PlanChange, name: (exerciseId: number) => string): WeekPlan[] {
  return Array.from({ length: p.weeks }, (_, i): WeekPlan => {
    const week = i + 1
    if (p.light.includes(week)) return { week, kind: 'light', title: 'Go lighter', detail: `About ${Math.round((1 - LIGHT_WEEK.sets) * 100)}% fewer sets and ${Math.round((1 - LIGHT_WEEK.load) * 100)}% less weight. Same lifts.` }
    const adds = p.adds.filter((a) => a.week === week)
    const more = adds.length > 0 ? `One more set of ${listWords([...new Set(adds.map((a) => name(a.exerciseId)))])}.` : ''
    if (week === 1) return { week, kind: 'build', title: 'Find your level', detail: p.ranges.length > 0 ? 'Heavier sets start now. Leave a rep or two in the tank.' : 'Match last time and add a rep where you can.' }
    if (week === p.weeks) return { week, kind: 'build', title: 'Finish strong', detail: `Go for a new best on your main lifts. ${more}`.trim() }
    if (p.light.includes(week - 1)) return { week, kind: 'build', title: 'Back to full weight', detail: `You should feel fresh. Pick up where you left off. ${more}`.trim() }
    return { week, kind: 'build', title: 'Build', detail: more || 'Keep adding reps, then weight.' }
  })
}

// ---- What to lift next ----

export type TargetKind = 'up' | 'reps' | 'hold' | 'down' | 'new'
export interface LiftTarget {
  exerciseId: number
  kind: TargetKind
  /** last time's top weight and this time's; null = bodyweight or never done */
  from: number | null
  to: number | null
  unit: Unit
  /** reps to aim for on the sets at that weight; null = same as last time */
  reps: number | null
  /** a set count the plan calls for now; null = same as last time */
  sets: number | null
  reason: string
}

const isWork = (x: { type: string }) => x.type !== 'warmup'
/** Time without any workout after which weights start lower. */
const LAYOFF_DAYS = 14, LONG_LAYOFF_DAYS = 28, RARE_LIFT_DAYS = 42

function feelLastTime(s: CoachSnapshot, exerciseId: number, last: CoachSession) {
  return s.reviews.find((r) => r.workout_id === last.workoutId)?.lift_feel?.[exerciseId] ?? null
}

/** Down by a share, rounded to the weight steps, and always at least one step. */
function lower(w: number, factor: number, step: number): number {
  return Math.max(step, Math.min(Math.floor((w * factor) / step + 1e-6) * step, w - step))
}

/** What one routine lift should be next time, and why. `s.now` is when the workout starts. */
export function liftTarget(s: CoachSnapshot, dayId: number, row: RoutineRow): LiftTarget | null {
  const e = s.exercises.get(row.exerciseId)
  if (!e || e.isCardio) return null
  const { repMin, repMax } = row
  const last = lastSessionFor(s, e.id, dayId, s.now)
  const work = last ? workingSets(last) : []
  const out = (kind: TargetKind, from: number | null, to: number | null, unit: Unit, reps: number | null, reason: string): LiftTarget =>
    ({ exerciseId: e.id, kind, from, to, unit, reps, sets: null, reason })
  if (!last || work.length === 0) {
    return out('new', null, null, s.profile.unit, null, e.equipment === 'bodyweight'
      ? `First time. Do as many good reps as you can, up to ${repMax}, and leave one or two in the tank.`
      : `First time. Pick a weight you could lift about ${repMax + 2} times and do ${repMin} to ${repMax}.`)
  }

  const loaded = work.filter((x) => x.weight !== null)
  const unit = (loaded[0] ?? work[0]).unit
  const step = s.steps[unit]
  const top = loaded.length === 0 ? null : e.isAssisted ? Math.min(...loaded.map((x) => x.weight!)) : Math.max(...loaded.map((x) => x.weight!))
  const topReps = work.filter((x) => x.weight === top).map((x) => x.reps!)
  const least = Math.min(...topReps)
  const w = (n: number) => `${fmtWeight(n)} ${unit}`
  /** can the load go down in a way that makes it easier? */
  const canDrop = top !== null && !e.isAssisted && top > step
  const feel = feelLastTime(s, e.id, last)

  if (feel === 'pain') {
    return canDrop
      ? out('down', top, lower(top, 0.85, step), unit, null, 'You marked this as painful last time, so go about 15% lighter and slower. If it still hurts, stop the lift and do something else.')
      : out('hold', top, top, unit, null, 'You marked this as painful last time. Only do it if it feels normal today, and stop if it hurts.')
  }

  const lastWorkout = s.workouts.findLast((x) => x.date < s.now)?.date ?? last.date
  const away = Math.floor((s.now - lastWorkout) / DAY_MS), since = Math.floor((s.now - last.date) / DAY_MS)
  if (canDrop && (away >= LAYOFF_DAYS || since >= RARE_LIFT_DAYS)) {
    const long = away >= LONG_LAYOFF_DAYS
    return out('down', top, lower(top, long ? 0.8 : 0.9, step), unit, null, away >= LAYOFF_DAYS
      ? `It's been ${away} days since your last workout. Start about ${long ? 20 : 10}% lighter. Your strength comes back quickly, and this keeps the soreness down.`
      : `You last did this ${since} days ago. Start about 10% lighter and work back up.`)
  }

  const hint = progressionHint({ lastSets: last.sets, repMin, repMax, isLower: e.isLower, isAssisted: e.isAssisted, increments: s.increments })
  if (hint.kind === 'reps') return out('reps', null, null, unit, null, `Every set reached ${repMax} last time. Add a rep to one set, or hold a little weight.`)
  if (hint.kind === 'increase') {
    if (feel === 'grind') return out('hold', top, top, unit, null, `You hit your reps at ${w(hint.from)}, but called it a grind. Do it once more so it feels solid, then the weight goes up.`)
    if (e.isAssisted) return hint.to === hint.from ? out('reps', top, top, unit, null, `You no longer need help for ${repMax} reps. Try it without the machine.`)
      : out('up', hint.from, hint.to, unit, repMin, `All sets reached ${repMax} with ${w(hint.from)} of help. Take a little help away and aim for ${repMin} or more.`)
    // On small weights the next step can be a big jump: 10 to 15 lb is half as much again.
    const jump = hint.to / hint.from - 1
    if (jump > 0.125 && least < repMax + 2) {
      return out('reps', top, top, unit, null, `You're at the top of your reps, but the next weight up is a ${Math.round(jump * 100)}% jump. Get every set to ${repMax + 2} first.`)
    }
    // Far past the range: go straight to a weight that fits it, up to 15% more.
    const fits = least >= repMax + 3 ? Math.floor(Math.min((hint.from * (1 + least / 30)) / (1 + repMax / 30), hint.from * 1.15) / step) * step : 0
    if (fits > hint.to) return out('up', hint.from, fits, unit, repMin, `You did ${least} or more reps at ${w(hint.from)}, well past the ${repMin} to ${repMax} you're aiming for. This weight should put you back in the range.`)
    return out('up', hint.from, hint.to, unit, repMin, `${work.length === 1 ? 'Your set' : `All ${work.length} sets`} reached ${repMax} reps at ${w(hint.from)}. Add weight and aim for ${repMin} or more.`)
  }

  if (canDrop) {
    const earlier = (s.sessions.get(e.id) ?? []).filter((x) => x.date > s.now - 56 * DAY_MS && x.date < last.date)
    const peak = Math.max(0, ...earlier.flatMap((x) => workingSets(x).map((y) => convert(y.weight ?? 0, y.unit, unit))))
    const rebuilding = top < peak * 0.95
    if (!rebuilding) {
      const before = lastSessionFor(s, e.id, dayId, last.date)
      const beforeTop = before ? workingSets(before).filter((x) => x.weight !== null && x.unit === unit && x.weight >= top).map((x) => x.reps!) : []
      if (least < repMin && beforeTop.length > 0 && Math.min(...beforeTop) < repMin) {
        return out('down', top, lower(top, 0.9, step), unit, repMin, `You fell short of ${repMin} reps twice in a row at ${w(top)}. Take about 10% off, get clean sets, then build back up.`)
      }
      const st = stall(liftPoints(s, e.id, s.now), s.now)
      if (st) return out('down', top, lower(top, 0.9, step), unit, Math.min(repMax, Math.max(repMin, least)), `No new best in ${st.sessions} sessions. Take about 10% off, hit every rep cleanly, then build past ${w(top)}.`)
    } else return out('reps', top, top, unit, null, `You're building back up from a lighter weight. Same weight, one more rep.`)
  }
  const short = work.findIndex((x) => x.reps! < repMax)
  return out('reps', top, top, unit, null, `You did ${work.map((x) => x.reps).join(', ')} last time. Same ${top === null ? 'thing' : 'weight'}, one more rep${work.length > 1 ? ` on set ${short + 1}` : ''}. At ${repMax} on every set${top === null ? ', make it harder' : e.isAssisted ? ', you need less help' : ', the weight goes up'}.`)
}

/** Every lift of a routine day, with any extra set the plan calls for. */
export function dayTargets(s: CoachSnapshot, p: CoachPlan, dayId: number): LiftTarget[] {
  const day = s.routine.find((d) => d.id === dayId)
  const week = planWeek(p, s.now)
  return (day?.rows ?? []).flatMap((row) => {
    const t = liftTarget(s, dayId, row)
    if (!t) return []
    // Each extra set is given once. After that the log carries it, so taking it off again sticks.
    const due = p.adds.filter((a) => a.rowId === row.rowId && a.exerciseId === row.exerciseId && a.week <= week
      && !(s.sessions.get(a.exerciseId) ?? []).some((x) => x.splitDayId === dayId && x.date >= weekFrom(p, a.week) && x.date < s.now
        && !s.lightWeeks.some((l) => x.date >= l.from && x.date < l.to)))
    if (due.length === 0 || t.kind === 'down') return [t]
    const sets = Math.max(...due.map((a) => a.to))
    return currentSets(s, dayId, row) >= sets ? [t] : [{ ...t, sets, reason: `${t.reason} One extra set too, for your ${muscleName(due[0].muscle)}.` }]
  })
}

/** Put the targets into a workout's filled-in sets. Lighter back-off sets keep their weight. */
export function applyTargets<S extends { weight: number | null; unit: Unit; reps: number | null; type: string }, P extends { exercise_id: number; sets: S[] }>(
  filled: readonly P[], targets: readonly LiftTarget[], repMax: ReadonlyMap<number, number>,
): P[] {
  const by = new Map(targets.map((t) => [t.exerciseId, t]))
  return filled.map((p) => {
    const t = by.get(p.exercise_id)
    if (!t || t.kind === 'new') return p
    let sets = [...p.sets]
    if (t.to !== null && t.from !== null && t.to !== t.from) {
      const moves = (w: number) => w === t.from || (t.kind === 'down' && w > t.to!)
      sets = sets.map((x) => (isWork(x) && x.weight !== null && x.unit === t.unit && moves(x.weight) ? { ...x, weight: t.to, reps: t.reps ?? x.reps } : x))
    } else if (t.kind === 'reps') {
      const max = repMax.get(p.exercise_id) ?? Infinity
      const i = sets.findIndex((x) => isWork(x) && x.reps !== null && x.reps < max)
      const at = i >= 0 ? i : sets.findIndex((x) => isWork(x) && x.reps !== null)
      sets = sets.map((x, n) => (n === at ? { ...x, reps: x.reps! + 1 } : x))
    }
    const model = sets.findLast(isWork)
    while (t.sets !== null && model && sets.filter(isWork).length < t.sets) sets.push({ ...model, type: 'normal' })
    return { ...p, sets }
  })
}

// ---- How it is going ----

export interface PlanCheck {
  week: number
  /** finished workouts in completed weeks against what was planned, and this week's */
  done: number
  planned: number
  thisWeek: number
  lifts: { exerciseId: number; percent: number }[]
  proposal: ChangeProposal | null
}

/** Change in the best estimated one-rep max since the plan began, for lifts with something on both sides. */
export function liftChanges(s: CoachSnapshot, p: CoachPlan): { exerciseId: number; percent: number }[] {
  return [...s.sessions.keys()].flatMap((id) => {
    const pts = liftPoints(s, id, Math.min(s.now, p.until))
    const before = pts.filter((x) => x.date < p.from && x.date >= addDays(p.from, -42)), after = pts.filter((x) => x.date >= p.from)
    if (before.length === 0 || after.length === 0) return []
    const best = (xs: typeof pts) => Math.max(...xs.map((x) => x.e1rm))
    return [{ exerciseId: id, percent: Math.round((best(after) / best(before) - 1) * 100), n: after.length }]
  }).sort((a, b) => b.percent - a.percent || b.n - a.n).map(({ exerciseId, percent }) => ({ exerciseId, percent }))
}

export function planCheck(s: CoachSnapshot, p: CoachPlan): PlanCheck {
  const running = s.now < p.until
  const counts = planWorkouts(s, p)
  const week = counts.length
  const full = running ? counts.slice(0, -1) : counts
  const done = full.reduce((a, b) => a + b, 0)
  return {
    week, done, planned: full.length * p.perWeek, thisWeek: counts[week - 1] ?? 0,
    lifts: liftChanges(s, p), proposal: running ? planEdit(s, p, week, full) : null,
  }
}

function planEdit(s: CoachSnapshot, p: CoachPlan, week: number, full: readonly number[]): ChangeProposal | null {
  const edit = (key: string, title: string, reason: string, o: { light?: number[]; perWeek?: number }): ChangeProposal => ({
    key: `plan-${p.id}-${key}`, title, reason,
    change: {
      kind: 'plan-edit', planId: p.id,
      ...(o.light && { light: { from: p.light, to: o.light } }), ...(o.perWeek !== undefined && { perWeek: { from: p.perWeek, to: o.perWeek } }),
    },
  })
  const recent = full.slice(-3)
  const share = recent.length === 0 ? 1 : recent.reduce((a, b) => a + b, 0) / (recent.length * p.perWeek)
  const next = week + 1
  const signs = [...new Set([...fatigueSigns(s, lastFullWeek(s.now)), ...fatigueSigns(s, weekStart(s.now))])]
  const lightLately = s.lightWeeks.some((l) => l.from <= s.now && l.to > s.now - 21 * DAY_MS)

  // Tired now: bring the light week forward.
  if (signs.length >= 2 && !lightLately && next < p.weeks && !p.light.includes(next)) {
    const later = p.light.find((w) => w > next)
    return edit(`light-${next}`, later ? `Move your light week up to week ${next}` : `Make week ${next} a light week`,
      `I see ${listWords(signs)}. ${later ? `The light week was planned for week ${later}, but you look like you need it sooner.` : 'A week of less work should help you get going again.'}`,
      { light: [...p.light.filter((w) => w < week || w > next + 3), next].sort((a, b) => a - b) })
  }
  // Rested already: a light week would only cost training.
  const due = p.light.includes(week) && planWorkouts(s, p)[week - 1] === 0 ? week : p.light.includes(next) ? next : null
  if (due !== null && recent.length >= 2 && share < 0.7 && signs.length === 0) {
    return edit(`skip-${due}`, `Skip the light week in week ${due}`,
      `You did ${recent.reduce((a, b) => a + b, 0)} of ${recent.length * p.perWeek} planned workouts over the last ${recent.length} weeks, and nothing in your check-ins says you're worn out. You've already had the rest, so keep building.`,
      { light: p.light.filter((w) => w !== due) })
  }
  // Keeps missing days: plan for the number that happens.
  if (recent.length >= 2 && share < 0.7 && p.perWeek > 2) {
    const average = recent.reduce((a, b) => a + b, 0) / recent.length
    const to = Math.max(2, Math.min(p.perWeek - 1, Math.ceil(average)))
    return edit(`days-${to}`, `Plan for ${to} workouts a week`,
      `You planned ${p.perWeek} and averaged ${round1(average)} over the last ${recent.length} weeks. A plan you can keep works better than one you can't. Your routine stays the same and picks up where you left off.`, { perWeek: to })
  }
  return null
}
