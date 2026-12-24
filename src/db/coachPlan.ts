// The running plan, as the workout screens use it.
import { getChanges, latestPlan } from './coach'
import { loadSnapshot } from './coachData'
import { db as defaultDb, type WorkoutDB } from './db'
import { getSettings } from './settings'
import type { CoachPlan, CoachSnapshot } from '../logic/coachData'
import { inLightWeek } from '../logic/coachData'
import { applyTargets, dayTargets, type LiftTarget } from '../logic/coachPlan'
import type { PrefilledExercise } from '../logic/prefill'

/** The plan in force, or null. With Coach SHEA turned off the plan waits: nobody can see it, so it must not set weights. */
export async function planAt(profileId: number, at: number, db: WorkoutDB = defaultDb): Promise<CoachPlan | null> {
  if (!(await getSettings(db)).showCoach) return null
  const p = latestPlan(await getChanges(profileId, db))
  return p && at >= p.from && at < p.until ? p : null
}

/** What to lift, with reasons. In a light week only a lift that hurt or was away needs its own note. */
export function targetsNow(s: CoachSnapshot, p: CoachPlan, dayId: number): LiftTarget[] {
  const all = dayTargets(s, p, dayId)
  return inLightWeek(s, s.now) ? all.filter((t) => t.kind === 'down') : all
}

async function load(profileId: number, dayId: number | null, at: number, db: WorkoutDB) {
  if (dayId === null || !(await planAt(profileId, at, db))) return null
  const loaded = await loadSnapshot(at, db, 'workout')
  if (!loaded?.snapshot.plan || loaded.profileId !== profileId) return null
  return { snapshot: loaded.snapshot, targets: targetsNow(loaded.snapshot, loaded.snapshot.plan, dayId) }
}

/** Move a new workout's filled-in sets on to what the plan calls for. Does nothing without a running plan. */
export async function applyPlan(
  filled: PrefilledExercise[], profileId: number, dayId: number | null, at: number, db: WorkoutDB = defaultDb,
): Promise<PrefilledExercise[]> {
  const found = await load(profileId, dayId, at, db)
  if (!found) return filled
  const day = found.snapshot.routine.find((d) => d.id === dayId)
  return applyTargets(filled, found.targets, new Map(day?.rows.map((r) => [r.exerciseId, r.repMax])))
}

/** Exercise id → why the plan filled in what it did, for a workout that began at `at`. Null without a plan. */
export async function planReasons(profileId: number, dayId: number | null, at: number, db: WorkoutDB = defaultDb): Promise<{ light: boolean; lifts: Map<number, string> } | null> {
  const found = await load(profileId, dayId, at, db)
  return found && { light: inLightWeek(found.snapshot, at), lifts: new Map(found.targets.map((t) => [t.exerciseId, t.reason])) }
}
