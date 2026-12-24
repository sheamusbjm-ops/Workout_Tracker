// Routine changes the coach can suggest, each with the numbers behind it. Pure: nothing here edits the routine.
import type { ChangeProposal, CoachChange, LiftFeel, RoutineChange } from '../db/types'
import { MUSCLE_LABELS, type Muscle } from '../db/muscles'
import {
  addWeeks, DAY_MS, round1, roundTo, type CoachSnapshot, type RoutineDay, type RoutineRow,
} from './coachData'
import {
  alternatives, currentSets, dropOff, lastSessionFor, liftPoints, muscleWeeks, stall, workingSets, workoutsPerWeek,
} from './coachLifts'
import { progressionHint } from './progression'
import { fmtWeight } from '../format'

/** ACSM 2026: about 10 hard sets per muscle per week for growth, each major muscle at least twice a week. */
export const WEEKLY_SETS_GOAL = 10
export const LIGHT_WEEK = { sets: 0.6, load: 0.9, days: 7 } as const
const MAX_CHANGES = 3
const COOLDOWN_DAYS = 21
const GROWTH_MUSCLES: readonly Muscle[] = [
  'chest', 'lats', 'upper_back', 'quads', 'hamstrings', 'glutes', 'side_delts', 'biceps', 'triceps',
]

export const muscleName = (m: string) => (MUSCLE_LABELS[m as Muscle] ?? m).toLowerCase()

interface Slot { day: RoutineDay; row: RoutineRow }
const slotsFor = (s: CoachSnapshot, test: (r: RoutineRow) => boolean): Slot[] =>
  s.routine.flatMap((day) => day.rows.filter(test).map((row) => ({ day, row })))

/** The slot a lift was last trained in, else its first slot. */
function slotOf(s: CoachSnapshot, exerciseId: number): Slot | null {
  const slots = slotsFor(s, (r) => r.exerciseId === exerciseId)
  const lastDay = s.sessions.get(exerciseId)?.at(-1)?.splitDayId
  return slots.find((x) => x.day.id === lastDay) ?? slots[0] ?? null
}

/** How a lift felt in recent check-ins, newest first. */
export function recentFeels(s: CoachSnapshot, until = Infinity, days = 28): Map<number, LiftFeel[]> {
  const out = new Map<number, LiftFeel[]>()
  const end = Math.min(until, s.now + 1)
  for (const r of s.reviews) {
    if (r.started_at >= end || r.started_at < end - days * DAY_MS) continue
    for (const [id, feel] of Object.entries(r.lift_feel ?? {})) {
      out.set(Number(id), [...(out.get(Number(id)) ?? []), feel])
    }
  }
  return out
}

export function swapProposal(s: CoachSnapshot, exerciseId: number, reason: string): ChangeProposal | null {
  const slot = slotOf(s, exerciseId)
  const from = s.exercises.get(exerciseId)
  if (!slot || !from) return null
  const to = alternatives(s, exerciseId, new Set(slot.day.rows.map((r) => r.exerciseId)))[0]
  if (!to) return null
  return {
    key: `swap-${exerciseId}`,
    title: `Swap ${from.name} for ${to.name} on ${slot.day.label}`,
    reason,
    change: { kind: 'swap', rowId: slot.row.rowId, dayId: slot.day.id, exerciseId, toExerciseId: to.id },
  }
}

/** A lighter starting weight for a lift next time, rounded to what the plates allow. */
export function lighterProposal(s: CoachSnapshot, exerciseId: number, factor: number, reason: string): ChangeProposal | null {
  const slot = slotOf(s, exerciseId)
  const ex = s.exercises.get(exerciseId)
  if (!slot || !ex || ex.isAssisted) return null
  const last = lastSessionFor(s, exerciseId, slot.day.id)
  const loaded = last ? workingSets(last).filter((x) => x.weight !== null && x.weight > 0) : []
  if (loaded.length === 0) return null
  const top = loaded.reduce((a, b) => (b.weight! > a.weight! ? b : a))
  const step = s.steps[top.unit]
  const to = Math.min(roundTo(top.weight! * factor, step), top.weight! - step)
  if (to <= 0) return null
  return {
    key: `lighter-${exerciseId}`,
    title: `Take ${ex.name} down to ${fmtWeight(to)} ${top.unit} on ${slot.day.label}`,
    reason,
    change: { kind: 'load', dayId: slot.day.id, exerciseId, from: top.weight!, to, unit: top.unit, reps: null },
  }
}

/** Every routine slot whose last session reached the top of its rep range on all sets. */
export function loadIncreases(s: CoachSnapshot, until = Infinity): ChangeProposal[] {
  const feels = recentFeels(s, until)
  return s.routine.flatMap((day) => day.rows.flatMap((row): ChangeProposal[] => {
    const ex = s.exercises.get(row.exerciseId)
    const last = lastSessionFor(s, row.exerciseId, day.id)
    if (!ex || ex.isCardio || !last || last.date < s.now - 21 * DAY_MS) return []
    const feel = feels.get(ex.id)?.[0]
    if (feel === 'pain' || feel === 'grind') return []
    const hint = progressionHint({
      lastSets: last.sets, repMin: row.repMin, repMax: row.repMax,
      isLower: ex.isLower, isAssisted: ex.isAssisted, increments: s.increments,
    })
    if (hint.kind !== 'increase' || hint.to === hint.from) return []
    const n = workingSets(last).length
    return [{
      key: `load-${day.id}-${ex.id}-${hint.to}`,
      title: ex.isAssisted
        ? `Drop ${ex.name} to ${fmtWeight(hint.to)} ${hint.unit} of help on ${day.label}`
        : `Move ${ex.name} up to ${fmtWeight(hint.to)} ${hint.unit} on ${day.label}`,
      reason: `${n === 1 ? 'Your set' : `All ${n} sets`} reached ${row.repMax}+ reps at ${fmtWeight(hint.from)} ${hint.unit} last time. `
        + `That is the top of your ${row.repMin}–${row.repMax} range, so start again at ${hint.repTarget} reps with a little more weight.`,
      change: { kind: 'load', dayId: day.id, exerciseId: ex.id, from: hint.from, to: hint.to, unit: hint.unit, reps: hint.repTarget },
    }]
  }))
}

/** Separate signs that fatigue is building up, in plain words. Two or more suggest a light week. */
export function fatigueSigns(s: CoachSnapshot, week: number): string[] {
  const end = addWeeks(week, 1)
  const signs: string[] = []
  const reviews = s.reviews.filter((r) => r.started_at >= week && r.started_at < end)
  const energy = reviews.flatMap((r) => (r.energy === null ? [] : [r.energy]))
  const effort = reviews.flatMap((r) => (r.effort === null ? [] : [r.effort]))
  const low = energy.filter((e) => e <= 2).length
  if (energy.length >= 2 && low / energy.length >= 0.5) signs.push(`low energy in ${low} of ${energy.length} check-ins`)
  const hard = effort.filter((e) => e >= 9).length
  if (effort.length >= 2 && hard / effort.length > 0.6) signs.push(`${hard} of ${effort.length} workouts rated all out`)
  const down = [...s.sessions.keys()].filter((id) => dropOff(liftPoints(s, id, end), week, end) !== null)
  if (down.length >= 2) signs.push(`${down.length} lifts at least 5% under their recent best`)
  const grinding = [...recentFeels(s, end, 14)].filter(([, f]) => f[0] === 'grind' && f[1] === 'grind').length
  if (grinding >= 2) signs.push(`${grinding} lifts that were a grind twice in a row`)
  return signs
}

export function lightWeekProposal(reason: string): ChangeProposal {
  return {
    key: 'light-week',
    title: 'Take a light week',
    reason,
    change: { kind: 'light-week', days: LIGHT_WEEK.days, from: null, until: null },
  }
}

export interface Attendance { average: number; goal: number; short: boolean }

/** Average workouts over four weeks against the user's own goal, or twice a week if they haven't set one. */
export function attendance(s: CoachSnapshot, week: number): Attendance | null {
  const first = s.workouts[0]?.date
  if (first === undefined || first >= addWeeks(week, -2)) return null
  const counts = workoutsPerWeek(s, week, 4).slice(first >= addWeeks(week, -3) ? 1 : 0)
  const average = round1(counts.reduce((a, b) => a + b, 0) / counts.length)
  const goal = s.profile.training_days ?? 2
  return { average, goal, short: s.profile.training_days === null ? average < 2 : average < goal * 0.7 }
}

/** Average weekly hard sets over four weeks, for muscles whose average is under the goal. Lowest first. */
export function lowMuscles(s: CoachSnapshot, week: number): { muscle: Muscle; average: number }[] {
  if (workoutsPerWeek(s, week, 4).filter((n) => n > 0).length < 3) return []
  const weeks = muscleWeeks(s, week, 4)
  return GROWTH_MUSCLES
    .map((muscle) => ({ muscle, average: round1((weeks.get(muscle) ?? [0]).reduce((a, b) => a + b, 0) / 4) }))
    .filter((m) => m.average < WEEKLY_SETS_GOAL - 1)
    .sort((a, b) => a.average - b.average)
}

/** One more set where the muscle is already trained, or a new lift if the routine has none. */
export function moreVolumeProposal(s: CoachSnapshot, muscle: Muscle, average: number): ChangeProposal | null {
  const why = `${MUSCLE_LABELS[muscle]} averaged ${average} hard sets a week over the last 4 weeks. About ${WEEKLY_SETS_GOAL} is a good target for growth, `
  const slots = slotsFor(s, (r) => {
    const e = s.exercises.get(r.exerciseId)
    return e?.primary === muscle && !e.isCardio
  }).map((x) => ({ ...x, n: currentSets(s, x.day.id, x.row), logged: (s.sessions.get(x.row.exerciseId)?.at(-1)?.date ?? 0) > s.now - 42 * DAY_MS }))
  const slot = slots.filter((x) => x.n < 5).sort((a, b) => Number(b.logged) - Number(a.logged) || a.n - b.n)[0]
  if (slot) {
    const name = s.exercises.get(slot.row.exerciseId)!.name
    return {
      key: `volume-${muscle}`,
      title: `Add a set of ${name} on ${slot.day.label} (${slot.n} to ${slot.n + 1})`,
      reason: `${why}and one more set of ${slot.logged ? 'a lift you already do' : 'a lift already in your routine'} is the simplest step toward it.`,
      change: { kind: 'sets', rowId: slot.row.rowId, dayId: slot.day.id, exerciseId: slot.row.exerciseId, from: slot.n, to: slot.n + 1 },
    }
  }
  if (slots.length > 0) return null
  const lower = (['quads', 'hamstrings', 'glutes'] as Muscle[]).includes(muscle)
  const day = s.routine
    .filter((d) => d.rows.some((r) => s.exercises.get(r.exerciseId)?.isLower === lower))
    .sort((a, b) => a.rows.length - b.rows.length)[0]
  const known = [...s.exercises.values()].find((e) => e.primary === muscle && !e.isCardio)
  if (!day || !known) return null
  const pool = [known, ...alternatives(s, known.id)]
  const pick = pool.sort((a, b) => (s.sessions.get(b.id)?.length ?? 0) - (s.sessions.get(a.id)?.length ?? 0))[0]
  return {
    key: `volume-${muscle}`,
    title: `Add ${pick.name} to ${day.label}, 2 sets of 8–12`,
    reason: `${why}and nothing in your routine trains it directly yet.`,
    change: { kind: 'add', dayId: day.id, exerciseId: pick.id, sets: 2, repMin: 8, repMax: 12 },
  }
}

export type PastDecision = Pick<CoachChange, 'key' | 'status' | 'decided_at'>

/** Up to three changes for the week after `week`, most important first. */
export function proposeChanges(
  s: CoachSnapshot, week: number, decisions: readonly PastDecision[] = [],
  /** a running plan's own suggestion, or null if it has none; leave out when no plan is running */
  planChange?: ChangeProposal | null,
): ChangeProposal[] {
  const end = addWeeks(week, 1)
  if (!s.workouts.some((w) => w.date >= week && w.date < end)) return []
  const resting = new Set(decisions
    .filter((d) => d.status !== 'proposed' && d.decided_at !== null && d.decided_at > s.now - COOLDOWN_DAYS * DAY_MS)
    .map((d) => d.key))
  const out: ChangeProposal[] = []
  const push = (p: ChangeProposal | null | undefined) => {
    if (!p || resting.has(p.key)) return false
    // one change per lift per week, so its effect can be seen
    const lift = 'exerciseId' in p.change ? p.change.exerciseId : null
    if (lift !== null && out.some((o) => 'exerciseId' in o.change && o.change.exerciseId === lift)) return false
    out.push(p)
    return true
  }

  // 1. Pain comes first.
  for (const [id, feels] of recentFeels(s, end)) {
    if (feels[0] !== 'pain') continue
    const hurt = feels.filter((f) => f === 'pain').length
    const name = s.exercises.get(id)?.name ?? 'This lift'
    if (hurt >= 2) {
      push(swapProposal(s, id, `You marked ${name} as painful ${hurt} times in the last 4 weeks. This trains the same muscle a different way. If it still hurts, stop and have a doctor or physical therapist look at it.`))
    } else if (planChange === undefined) {
      push(lighterProposal(s, id, 0.85, `You marked ${name} as painful last time. Go about 15% lighter and slower. If it still hurts, stop that lift and get it checked.`))
    }
  }

  // A running plan already handles weights, extra sets and light weeks. Only offer to adjust the plan itself.
  if (planChange !== undefined) { push(planChange); return out.slice(0, MAX_CHANGES) }

  // 2. Fatigue. A light week replaces anything that would add work.
  const lately = s.lightWeeks.some((w) => w.to > s.now - 28 * DAY_MS)
  const signs = fatigueSigns(s, week)
  if (signs.length >= 2 && !lately) {
    push(lightWeekProposal(`I saw ${signs.join(', and ')}. For 7 days your workouts will fill in with about 40% fewer sets and 10% less weight. Your normal numbers come back after.`))
    return out.slice(0, MAX_CHANGES)
  }

  // 3. One stalled lift.
  const stalled = [...s.sessions.keys()].flatMap((id) => {
    const st = slotOf(s, id) && stall(liftPoints(s, id, end), end)
    return st ? [{ id, st }] : []
  }).sort((a, b) => b.st.weeks - a.st.weeks)
  for (const { id, st } of stalled) {
    const name = s.exercises.get(id)!.name
    if (push(lighterProposal(s, id, 0.9, `${name} hasn't beaten its best in ${st.sessions} sessions over ${st.weeks} ${st.weeks === 1 ? 'week' : 'weeks'}. Drop about 10%, hit every rep cleanly, then build back past it.`))) break
  }

  // 4. More work for a muscle that is getting little, but only if workouts aren't being missed.
  if (signs.length === 0 && !attendance(s, week)?.short) {
    for (const { muscle, average } of lowMuscles(s, week)) if (push(moreVolumeProposal(s, muscle, average))) break
  }

  // 5. Lifts that have earned more weight.
  for (const p of loadIncreases(s, end)) {
    if (out.length >= MAX_CHANGES) break
    push(p)
  }
  return out.slice(0, MAX_CHANGES)
}

/** Short past-tense label for an accepted change, for the summary and history. */
export function changeEffect(c: RoutineChange): string {
  switch (c.kind) {
    case 'sets': return `Your next workout on that day will have ${c.to} sets.`
    case 'load': return `${fmtWeight(c.to)} ${c.unit} will be filled in next time that day comes up.`
    case 'swap': return 'Your routine now has the new lift.'
    case 'add': return 'It is in your routine now.'
    case 'light-week': return 'New workouts will fill in lighter for the next 7 days.'
    case 'food': return `Your target is now ${c.to.kcal?.toLocaleString('en-US')} calories. Give it two weeks and I'll check again.`
    case 'plan': return 'Your plan is running. Your next workout is filled in for you.'
    case 'plan-edit': return 'Your plan is updated.'
  }
}
