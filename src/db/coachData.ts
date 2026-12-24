// Gathers everything the coach reads into one snapshot.
import { db as defaultDb, type WorkoutDB } from './db'
import { getChanges, latestPlan, lightWeeks } from './coach'
import { readMany } from './readMany'
import { getHealthDays } from './health'
import { getNutritionRange } from './nutrition'
import { getActiveProfile } from './profile'
import { recentReviews } from './review'
import { getSettings } from './settings'
import type { Profile } from './types'
import { DAY_MS, type CoachProfile, type CoachSession, type CoachSnapshot } from '../logic/coachData'
import { localDay } from '../logic/coachWeek'
import { currentAge } from '../logic/profile'
import { nextSplitDay } from '../logic/nextSession'

function coachProfile(p: Profile, now: number): CoachProfile {
  const { name, unit, goal, experience, training_days, equipment, injuries, diet, allergies } = p
  return { name, unit, age: currentAge(p, now), goal, experience, training_days, equipment, injuries, diet, allergies }
}

/**
 * `forWorkout` reads only what filling in a workout needs: about seven months of training, and no food or health data.
 * It runs each time Train opens while a plan is on, so it must stay quick for someone with years of history.
 */
export async function loadSnapshot(now = Date.now(), db: WorkoutDB = defaultDb, forWorkout = false): Promise<{ profileId: number; snapshot: CoachSnapshot } | null> {
  const profile = await getActiveProfile(db)
  if (!profile) return null
  const settings = await getSettings(db)
  const workouts = (await db.workouts.where('[profile_id+started_at]').between([profile.id, forWorkout ? now - 210 * DAY_MS : -Infinity], [profile.id, forWorkout ? now : Infinity]).toArray())
    .filter((w) => w.ended_at !== null)
  const byId = new Map(workouts.map((w) => [w.id, w]))
  const wes = await readMany(db.workout_exercises, 'workout_id', [...byId.keys()])
  const sets = await readMany(db.sets, 'workout_exercise_id', wes.map((w) => w.id))
  const setsByWe = new Map<number, typeof sets>()
  for (const s of sets.sort((a, b) => a.set_index - b.set_index)) {
    const list = setsByWe.get(s.workout_exercise_id)
    if (list) list.push(s); else setsByWe.set(s.workout_exercise_id, [s])
  }
  const sessions = new Map<number, CoachSession[]>()
  for (const we of wes) {
    const w = byId.get(we.workout_id)!
    const session: CoachSession = {
      workoutId: w.id, date: w.started_at, splitDayId: w.split_day_id, variant: we.variant,
      sets: (setsByWe.get(we.id) ?? []).map(({ weight, unit, reps, type, completed, rpe }) => ({ weight, unit, reps, type, completed, rpe })),
    }
    const list = sessions.get(we.exercise_id)
    if (list) list.push(session); else sessions.set(we.exercise_id, [session])
  }
  for (const list of sessions.values()) list.sort((a, b) => a.date - b.date)

  const days = profile.split_id ? await db.split_days.where('split_id').equals(profile.split_id).sortBy('position') : []
  const rows = await db.split_day_exercises.where('split_day_id').anyOf(days.map((d) => d.id)).sortBy('position')
  const dayIds = new Set(days.map((d) => d.id))
  const lastDay = workouts.findLast((w) => w.split_day_id !== null && dayIds.has(w.split_day_id))
  const exercises = await db.exercises.toArray()

  const snapshot: CoachSnapshot = {
    now,
    profile: coachProfile(profile, now),
    secondaryWeight: settings.secondaryWeight,
    increments: { upperLb: settings.incUpperLb, lowerLb: settings.incLowerLb, upperKg: settings.incUpperKg, lowerKg: settings.incLowerKg },
    steps: { lb: settings.stepLb, kg: settings.stepKg },
    workouts: workouts.map((w) => ({ id: w.id, date: w.started_at, endedAt: w.ended_at!, title: w.title, splitDayId: w.split_day_id })),
    exercises: new Map(exercises.map((e) => [e.id, {
      id: e.id, name: e.name, primary: e.primary_muscle, secondary: e.secondary_muscles, equipment: e.equipment,
      isLower: e.is_lower, isAssisted: e.is_assisted, isCardio: !!e.cardio, formNotes: e.form_notes ?? null,
    }])),
    sessions,
    routine: days.map((d) => ({
      id: d.id, label: d.label,
      rows: rows.filter((r) => r.split_day_id === d.id)
        .map((r) => ({ rowId: r.id, exerciseId: r.exercise_id, sets: r.target_sets, repMin: r.rep_min, repMax: r.rep_max })),
    })),
    nextDayId: nextSplitDay(days, lastDay?.split_day_id)?.id ?? null,
    reviews: await recentReviews(profile.id, 200, db),
    bodyweights: (await db.body_weights.where('profile_id').equals(profile.id).sortBy('date')).map(({ date, weight, unit, source }) => ({ date, weight, unit, imported: source === 'apple_health' })),
    nutrition: forWorkout ? [] : await getNutritionRange(profile.id, localDay(now - 60 * DAY_MS), localDay(now), db),
    health: forWorkout ? [] : (await getHealthDays(profile.id, localDay(now - 60 * DAY_MS), localDay(now), db))
      .map(({ day, steps, sleep_min, resting_hr }) => ({ day, steps, sleep_min, resting_hr })),
    lightWeeks: await lightWeeks(profile.id, db),
    plan: latestPlan(await getChanges(profile.id, db)),
  }
  return { profileId: profile.id, snapshot }
}
