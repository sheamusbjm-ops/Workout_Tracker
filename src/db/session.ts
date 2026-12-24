// Workout session operations: start (with pre-fill), edit sets, finish, discard.
import { db as defaultDb, type WorkoutDB } from './db'
import type { WorkoutSet, SetType, Unit } from './types'
import { applyCoachChanges, lightWeeks } from './coach'
import { applyPlan } from './coachPlan'
import { buildSessionPlan, newSetFrom, type PastExercise } from '../logic/prefill'

/** The in-progress (unfinished) workout for a profile, if any. */
export async function activeWorkout(profileId: number, db: WorkoutDB = defaultDb) {
  return db.workouts.where('profile_id').equals(profileId).filter((w) => w.ended_at === null).first()
}

/**
 * A profile's most recent finished occurrence of an exercise before `before`, preferring the given split day.
 * Returns its sets in order.
 */
export async function lastPerformance(
  profileId: number, exerciseId: number, before: number, preferDayId: number | null, db: WorkoutDB = defaultDb,
): Promise<PastExercise | null> {
  const wes = await db.workout_exercises.where('exercise_id').equals(exerciseId).toArray()
  if (wes.length === 0) return null
  const workouts = await db.workouts.bulkGet([...new Set(wes.map((w) => w.workout_id))])
  const byId = new Map(workouts
    .filter((w) => w && w.profile_id === profileId && w.ended_at !== null && w.started_at < before)
    .map((w) => [w!.id, w!]))
  const candidates = wes
    .filter((we) => byId.has(we.workout_id))
    .sort((a, b) => {
      const wa = byId.get(a.workout_id)!, wb = byId.get(b.workout_id)!
      const da = preferDayId !== null && wa.split_day_id === preferDayId ? 1 : 0
      const dbb = preferDayId !== null && wb.split_day_id === preferDayId ? 1 : 0
      return dbb - da || wb.started_at - wa.started_at
    })
  // Light weeks are meant to be light, so the next normal session copies the last normal one.
  const light = await lightWeeks(profileId, db)
  const isLight = (we: { workout_id: number }) => light.some((l) => byId.get(we.workout_id)!.started_at >= l.from && byId.get(we.workout_id)!.started_at < l.to)
  const ordered = light.length === 0 ? candidates : [...candidates.filter((c) => !isLight(c)), ...candidates.filter(isLight)]
  for (const we of ordered) {
    const sets = await db.sets.where('workout_exercise_id').equals(we.id).sortBy('set_index')
    if (sets.length > 0) {
      return { variant: we.variant, sets: sets.map(({ weight, unit, reps, type, distance, duration_seconds }) => ({ weight, unit, reps, type, distance, duration_seconds })) }
    }
  }
  return null
}

/** What a workout for this split day starts with: last time's sets, moved on by the plan if one is running, plus any coach changes the user accepted. */
export async function planSession(
  profileId: number, splitDayId: number | null, startedAt: number, unit: Unit, db: WorkoutDB = defaultDb,
) {
  const rows = splitDayId !== null
    ? await db.split_day_exercises.where('split_day_id').equals(splitDayId).sortBy('position')
    : []
  const last = new Map<number, PastExercise>()
  for (const row of rows) {
    const p = await lastPerformance(profileId, row.exercise_id, startedAt, splitDayId, db)
    if (p) last.set(row.exercise_id, p)
  }
  const planned = await applyPlan(buildSessionPlan(rows, last, unit), profileId, splitDayId, startedAt, db)
  const plan = await applyCoachChanges(planned, profileId, splitDayId, startedAt, db)
  return { rows, last, plan }
}

/** Start a workout for a split day, pre-filled from the last time. `startedAt` allows backfilling. */
export async function startWorkout(
  profileId: number, splitDayId: number | null, opts: { startedAt?: number; unit?: Unit } = {}, db: WorkoutDB = defaultDb,
): Promise<number> {
  const startedAt = opts.startedAt ?? Date.now()
  const profile = await db.profiles.get(profileId)
  const unit = opts.unit ?? profile?.unit ?? 'lb'
  const day = splitDayId !== null ? await db.split_days.get(splitDayId) : undefined
  const { plan } = await planSession(profileId, splitDayId, startedAt, unit, db)

  return db.transaction('rw', db.workouts, db.workout_exercises, db.sets, async () => {
    const workoutId = await db.workouts.add({
      profile_id: profileId, split_day_id: splitDayId, started_at: startedAt, ended_at: null,
      notes: '', title: day?.label ?? 'Workout',
    })
    for (const [position, ex] of plan.entries()) {
      const weId = await db.workout_exercises.add({
        workout_id: workoutId, exercise_id: ex.exercise_id, position, notes: '', variant: ex.variant, superset_id: null,
      })
      await db.sets.bulkAdd(ex.sets.map((s, set_index) => blankSet(weId, set_index, s)))
    }
    return workoutId
  })
}

function blankSet(
  workout_exercise_id: number, set_index: number,
  s: { weight: number | null; unit: Unit; reps: number | null; type: SetType; distance?: number | null; duration_seconds?: number | null },
): Omit<WorkoutSet, 'id'> {
  return {
    workout_exercise_id, set_index, weight: s.weight, unit: s.unit, reps: s.reps, type: s.type, completed: false, rpe: null,
    distance: s.distance ?? null, duration_seconds: s.duration_seconds ?? null,
  }
}

export async function updateSet(id: number, changes: Partial<Omit<WorkoutSet, 'id' | 'workout_exercise_id'>>, db: WorkoutDB = defaultDb) {
  await db.sets.update(id, changes)
}

/** Add a set copying the previous one. `completed` is true when editing a finished workout. */
export async function addSet(workoutExerciseId: number, unit: Unit, completed = false, db: WorkoutDB = defaultDb) {
  return db.transaction('rw', db.sets, async () => {
    const sets = await db.sets.where('workout_exercise_id').equals(workoutExerciseId).sortBy('set_index')
    const prev = sets.at(-1)
    return db.sets.add({ ...blankSet(workoutExerciseId, sets.length, newSetFrom(prev, unit)), completed })
  })
}

/** Tick every set that has reps filled in (for backfilling). Blank sets stay unticked and are dropped on save. */
export async function completeAllSets(workoutId: number, db: WorkoutDB = defaultDb) {
  const weIds = await db.workout_exercises.where('workout_id').equals(workoutId).primaryKeys()
  await db.sets.where('workout_exercise_id').anyOf(weIds).filter((s) => s.reps !== null || s.duration_seconds !== null).modify({ completed: true })
}

/** Change when a workout happened, keeping its duration. */
export async function setWorkoutTimes(workoutId: number, startedAt: number, durationMs: number | null, db: WorkoutDB = defaultDb) {
  await db.workouts.update(workoutId, {
    started_at: startedAt,
    ended_at: durationMs === null ? null : startedAt + Math.max(0, durationMs),
  })
}

export async function removeSet(id: number, db: WorkoutDB = defaultDb) {
  await db.transaction('rw', db.sets, async () => {
    const set = await db.sets.get(id)
    if (!set) return
    await db.sets.delete(id)
    const rest = await db.sets.where('workout_exercise_id').equals(set.workout_exercise_id).sortBy('set_index')
    await Promise.all(rest.map((s, i) => (s.set_index !== i ? db.sets.update(s.id, { set_index: i }) : null)))
  })
}

/** New exercises start with this many sets. */
export const DEFAULT_NEW_SETS = 2

/** Add an exercise to a workout, pre-filled from its last performance. */
export async function addExerciseToWorkout(workoutId: number, exerciseId: number, db: WorkoutDB = defaultDb) {
  const workout = await db.workouts.get(workoutId)
  if (!workout) return
  const profile = await db.profiles.get(workout.profile_id)
  const last = await lastPerformance(workout.profile_id, exerciseId, workout.started_at, workout.split_day_id, db)
  const isCardio = !!(await db.exercises.get(exerciseId))?.cardio
  const [ex] = buildSessionPlan([{ exercise_id: exerciseId, target_sets: isCardio ? 1 : DEFAULT_NEW_SETS }], new Map(last ? [[exerciseId, last]] : []), profile?.unit ?? 'lb')
  await db.transaction('rw', db.workout_exercises, db.sets, async () => {
    const position = await db.workout_exercises.where('workout_id').equals(workoutId).count()
    const weId = await db.workout_exercises.add({
      workout_id: workoutId, exercise_id: exerciseId, position, notes: '', variant: ex.variant, superset_id: null,
    })
    // Sets added while editing a finished workout are ticked so they count.
    const done = workout.ended_at !== null
    await db.sets.bulkAdd(ex.sets.map((s, i) => ({ ...blankSet(weId, i, s), completed: done })))
  })
}

/**
 * Swap one exercise in a workout for another, in the same spot. Ticked sets of the old exercise are
 * dropped; the new one is pre-filled from its last performance with as many sets as the old one had.
 */
export async function swapWorkoutExercise(weId: number, exerciseId: number, db: WorkoutDB = defaultDb) {
  const we = await db.workout_exercises.get(weId)
  if (!we) return
  const workout = await db.workouts.get(we.workout_id)
  if (!workout) return
  const profile = await db.profiles.get(workout.profile_id)
  const oldCount = await db.sets.where('workout_exercise_id').equals(weId).count()
  const last = await lastPerformance(workout.profile_id, exerciseId, workout.started_at, workout.split_day_id, db)
  const [ex] = buildSessionPlan([{ exercise_id: exerciseId, target_sets: Math.max(1, oldCount || DEFAULT_NEW_SETS) }],
    new Map(last ? [[exerciseId, last]] : []), profile?.unit ?? 'lb')
  await db.transaction('rw', db.workout_exercises, db.sets, async () => {
    await db.sets.where('workout_exercise_id').equals(weId).delete()
    await db.workout_exercises.update(weId, { exercise_id: exerciseId, variant: ex.variant })
    const done = workout.ended_at !== null
    await db.sets.bulkAdd(ex.sets.map((s, i) => ({ ...blankSet(weId, i, s), completed: done })))
  })
}

export async function removeWorkoutExercise(id: number, db: WorkoutDB = defaultDb) {
  await db.transaction('rw', db.workout_exercises, db.sets, async () => {
    const we = await db.workout_exercises.get(id)
    if (!we) return
    await db.sets.where('workout_exercise_id').equals(id).delete()
    await db.workout_exercises.delete(id)
    const rest = await db.workout_exercises.where('workout_id').equals(we.workout_id).sortBy('position')
    await Promise.all(rest.map((r, i) => (r.position !== i ? db.workout_exercises.update(r.id, { position: i }) : null)))
  })
}

/** Count of sets not ticked off yet (these are dropped on finish). */
export async function incompleteSetCount(workoutId: number, db: WorkoutDB = defaultDb): Promise<number> {
  const weIds = await db.workout_exercises.where('workout_id').equals(workoutId).primaryKeys()
  return db.sets.where('workout_exercise_id').anyOf(weIds).filter((s) => !s.completed).count()
}

/** Finish: drop unticked sets and exercises left with no sets, and stamp the end time. */
export async function finishWorkout(workoutId: number, endedAt = Date.now(), db: WorkoutDB = defaultDb) {
  await db.transaction('rw', db.workouts, db.workout_exercises, db.sets, async () => {
    const wes = await db.workout_exercises.where('workout_id').equals(workoutId).sortBy('position')
    let position = 0
    for (const we of wes) {
      await db.sets.where('workout_exercise_id').equals(we.id).filter((s) => !s.completed).delete()
      const sets = await db.sets.where('workout_exercise_id').equals(we.id).sortBy('set_index')
      if (sets.length === 0) { await db.workout_exercises.delete(we.id); continue }
      await Promise.all(sets.map((s, i) => (s.set_index !== i ? db.sets.update(s.id, { set_index: i }) : null)))
      if (we.position !== position) await db.workout_exercises.update(we.id, { position })
      position++
    }
    await db.workouts.update(workoutId, { ended_at: endedAt })
  })
}

export async function deleteWorkout(workoutId: number, db: WorkoutDB = defaultDb) {
  await db.transaction('rw', [db.workouts, db.workout_exercises, db.sets, db.workout_reviews], async () => {
    await db.workout_reviews.delete(workoutId)
    const weIds = await db.workout_exercises.where('workout_id').equals(workoutId).primaryKeys()
    await db.sets.where('workout_exercise_id').anyOf(weIds).delete()
    await db.workout_exercises.bulkDelete(weIds)
    await db.workouts.delete(workoutId)
  })
}

/** Apply a progression hint: set weight (and optionally reps) on every unticked, non-warm-up set of an exercise. */
export async function applyToWorkingSets(
  workoutExerciseId: number, changes: { weight?: number | null; reps?: number }, db: WorkoutDB = defaultDb,
) {
  await db.sets.where('workout_exercise_id').equals(workoutExerciseId)
    .filter((s) => !s.completed && s.type !== 'warmup').modify(changes)
}
