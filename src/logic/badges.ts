// Badges for workouts done in SHEA. Each is earned once and never taken back. Rest days and missed weeks cost nothing.
import type { Unit } from '../db/types'
import { bestSet } from './compare'
import { setCounts, type GymExercise, type GymSet } from './gym'
import { startOfWeek } from './week'

export type BadgeId = 'pr' | 'streak' | 'first'
export interface Badge { id: BadgeId; name: string; how: string; earned: string }
/** In the order of the columns in badges.png. */
export const BADGES: readonly Badge[] = [
  { id: 'pr', name: 'New PR', how: 'Beat your best set on any lift.', earned: 'You beat a personal best.' },
  { id: 'streak', name: 'Workout streak', how: 'Reach your weekly training goal two weeks in a row.', earned: 'You reached your weekly goal two weeks in a row.' },
  { id: 'first', name: 'First try', how: 'Finish an exercise you’ve never done before.', earned: 'You finished an exercise you had never done.' },
]
/** Weeks in a row for the streak badge. */
const STREAK_WEEKS = 2

export interface HistoryLift { exerciseId: number; variant: string | null; exercise: GymExercise & { is_assisted?: boolean }; sets: readonly (GymSet & { unit: Unit })[] }
/** `shea` = done in the app. Imported workouts never earn a badge, but they are the past a new best has to beat. */
export interface HistoryWorkout { at: number; shea: boolean; lifts: readonly HistoryLift[] }

/** Every badge this history has earned. `goal` = training days a week from the profile. */
export function earnedBadges(history: readonly HistoryWorkout[], goal: number | null): BadgeId[] {
  const got = new Set<BadgeId>()
  const done = new Set<number>()
  const past = new Map<string, HistoryLift['sets'][number][]>()
  for (const w of [...history].sort((a, b) => a.at - b.at)) {
    const before = done.size
    const today = new Map<string, { lift: HistoryLift; sets: HistoryLift['sets'][number][] }>()
    const tried = new Set<number>()
    for (const lift of w.lifts) {
      const sets = lift.sets.filter((s) => setCounts(s, lift.exercise))
      if (sets.length === 0) continue
      // The very first workout is all new, which is no discovery.
      if (w.shea && before > 0 && !done.has(lift.exerciseId)) got.add('first')
      tried.add(lift.exerciseId)
      if (lift.exercise.cardio) continue
      // Another machine is another lift: its numbers can't be compared.
      const key = `${lift.exerciseId}|${lift.variant ?? ''}`
      const same = today.get(key)
      if (same) same.sets.push(...sets)
      else today.set(key, { lift, sets: [...sets] })
    }
    for (const [key, { lift, sets }] of today) {
      const old = past.get(key) ?? []
      const was = bestSet(old, lift.exercise.is_assisted)
      const now = bestSet([...old, ...sets], lift.exercise.is_assisted)
      // Earlier sets come first and win ties, so a different best is a better one.
      if (w.shea && was && JSON.stringify(was) !== JSON.stringify(now)) got.add('pr')
      past.set(key, [...old, ...sets])
    }
    for (const id of tried) done.add(id)
  }
  if (goal !== null && goal > 0 && longestGoalRun(history.filter((w) => w.shea).map((w) => w.at), goal) >= STREAK_WEEKS) got.add('streak')
  return BADGES.map((b) => b.id).filter((id) => got.has(id))
}

/** The most Monday-to-Sunday weeks in a row with training on at least `goal` days. */
export function longestGoalRun(startedAts: readonly number[], goal: number): number {
  const days = new Map<number, Set<number>>()
  for (const t of startedAts) {
    const week = startOfWeek(t)
    days.set(week, (days.get(week) ?? new Set()).add(new Date(t).getDay()))
  }
  let best = 0, run = 0, last = 0
  for (const week of [...days.keys()].sort((a, b) => a - b)) {
    // A week is 7 days, give or take the hour when clocks change.
    const next = Math.abs(week - last - 7 * 86_400_000) < 2 * 3600_000
    run = days.get(week)!.size < goal ? 0 : next ? run + 1 : 1
    last = week
    best = Math.max(best, run)
  }
  return best
}
