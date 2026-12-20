// Per-muscle stats for the muscle map: recovery, weekly volume, focus share, frequency.
import { isWorkingSet } from './stats'
import { weekStart, type VolumeSet } from './volume'

export interface MuscleSet extends VolumeSet {
  workoutId: number
  exerciseId: number
  exerciseName: string
}

const HOUR = 3600_000
const DAY = 24 * HOUR

/** Hard sets that fully tax a muscle (0% recovered right after). */
export const FULL_LOAD = 8
/** Hours a session's fatigue takes to fade, growing with the sets done: 2 days for a set or two, up to 5. */
export function recoveryHours(load: number): number {
  return Math.min(120, Math.max(48, 36 + 10 * load))
}

/** Weighted hard sets per muscle for each workout. */
export function loadsByWorkout(sets: readonly MuscleSet[], secondaryWeight = 0.5) {
  const out = new Map<number, { date: number; loads: Map<string, number> }>()
  for (const s of sets) {
    if (!isWorkingSet(s) || !s.primary) continue
    let w = out.get(s.workoutId)
    if (!w) out.set(s.workoutId, (w = { date: s.date, loads: new Map() }))
    w.loads.set(s.primary, (w.loads.get(s.primary) ?? 0) + 1)
    if (secondaryWeight > 0) {
      for (const m of s.secondary) if (m !== s.primary) w.loads.set(m, (w.loads.get(m) ?? 0) + secondaryWeight)
    }
  }
  return out
}

/** Remaining fatigue (in hard sets) at `now` from sessions of the given loads and dates. Fades linearly. */
export function fatigueAt(sessions: readonly { date: number; load: number }[], now: number): number {
  let f = 0
  for (const { date, load } of sessions) {
    const h = (now - date) / HOUR
    if (h < 0) continue
    f += load * Math.max(0, 1 - h / recoveryHours(load))
  }
  return f
}

export function recoveryPct(fatigue: number): number {
  return Math.round(100 * Math.max(0, 1 - fatigue / FULL_LOAD))
}

/** Hours from `now` until recovery reaches `target` %, or 0 if it already has. */
export function hoursUntilRecovered(sessions: readonly { date: number; load: number }[], now: number, target = 90): number {
  for (let h = 0; h <= 7 * 24; h++) {
    if (recoveryPct(fatigueAt(sessions, now + h * HOUR)) >= target) return h
  }
  return 7 * 24
}

export interface MuscleStat {
  muscle: string
  recovery: number
  readyInHours: number
  lastTrained: number | null
  thisWeek: number
  /** average weekly hard sets over the 4 full weeks before this one */
  avgWeek: number
  /** sessions per week that hit the muscle (≥1 hard set incl. secondary), over the last 4 weeks */
  frequency: number
  /** share of this muscle in the workouts that trained it, averaged (0–100) */
  focus: number
  /** share in the most recent workout that trained it (0–100) */
  lastFocus: number
  /** share of all weighted sets over the last 4 weeks (0–100) */
  share: number
  /** hard sets per week, oldest first, for the last `weeks` weeks ending this week */
  trend: number[]
  topExercises: { name: string; sets: number }[]
}

export function muscleStats(
  muscles: readonly string[], sets: readonly MuscleSet[], now: number,
  { secondaryWeight = 0.5, weeks = 8 } = {},
): Map<string, MuscleStat> {
  const workouts = [...loadsByWorkout(sets, secondaryWeight).values()].sort((a, b) => a.date - b.date)
  const thisWeek = weekStart(now)
  const weekStarts: number[] = []
  for (let i = weeks - 1; i >= 0; i--) { const d = new Date(thisWeek); d.setDate(d.getDate() - 7 * i); weekStarts.push(d.getTime()) }
  const fourWeeksAgo = (() => { const d = new Date(thisWeek); d.setDate(d.getDate() - 28); return d.getTime() })()
  const since28 = now - 28 * DAY

  let total28 = 0
  for (const w of workouts) if (w.date >= since28) for (const v of w.loads.values()) total28 += v

  // exercise sets per muscle (primary only, last 4 weeks)
  const exByMuscle = new Map<string, Map<string, number>>()
  for (const s of sets) {
    if (!isWorkingSet(s) || s.date < since28 || !s.primary) continue
    let m = exByMuscle.get(s.primary)
    if (!m) exByMuscle.set(s.primary, (m = new Map()))
    m.set(s.exerciseName, (m.get(s.exerciseName) ?? 0) + 1)
  }

  const out = new Map<string, MuscleStat>()
  for (const muscle of muscles) {
    const sessions = workouts.filter((w) => w.loads.has(muscle)).map((w) => {
      let tot = 0
      for (const v of w.loads.values()) tot += v
      const load = w.loads.get(muscle)!
      return { date: w.date, load, focus: tot ? (100 * load) / tot : 0 }
    })
    const fatigue = fatigueAt(sessions, now)
    const trend = weekStarts.map((ws, i) => {
      const end = weekStarts[i + 1] ?? Infinity
      return round1(sessions.filter((s) => s.date >= ws && s.date < end).reduce((a, s) => a + s.load, 0))
    })
    const prior = sessions.filter((s) => s.date >= fourWeeksAgo && s.date < thisWeek).reduce((a, s) => a + s.load, 0)
    const recent = sessions.filter((s) => s.date >= since28)
    const last = sessions[sessions.length - 1]
    out.set(muscle, {
      muscle,
      recovery: recoveryPct(fatigue),
      readyInHours: hoursUntilRecovered(sessions, now),
      lastTrained: last?.date ?? null,
      thisWeek: trend[trend.length - 1] ?? 0,
      avgWeek: round1(prior / 4),
      frequency: round1(recent.length / 4),
      focus: recent.length ? Math.round(recent.reduce((a, s) => a + s.focus, 0) / recent.length) : 0,
      lastFocus: last ? Math.round(last.focus) : 0,
      share: total28 ? Math.round((100 * recent.reduce((a, s) => a + s.load, 0)) / total28) : 0,
      trend,
      topExercises: [...(exByMuscle.get(muscle) ?? new Map<string, number>())]
        .map(([name, n]) => ({ name, sets: n })).sort((a, b) => b.sets - a.sets).slice(0, 3),
    })
  }
  return out
}

/** Common hypertrophy guideline: about 10–20 hard sets per muscle per week. */
export function volumeStatus(weekly: number): 'low' | 'good' | 'high' {
  return weekly < 10 ? 'low' : weekly > 20 ? 'high' : 'good'
}

function round1(n: number) { return Math.round(n * 10) / 10 }
