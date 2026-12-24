// The coach's saved conversation, suggestions and what the user decided about them.
import { db as defaultDb, type WorkoutDB } from './db'
import { swapTarget } from './nutrition'
import { getSettings } from './settings'
import { addDayExercise, removeDayExercise, updateDayExercise } from './repo'
import type { ChangeProposal, CoachChange, CoachMessage, PlanChange } from './types'
import { addDays, DAY_MS, type CoachPlan } from '../logic/coachData'
import { localDay } from '../logic/coachWeek'
import { adjustPlan, lightenPlan, type Adjustment } from '../logic/coachPrefill'
import type { PrefilledExercise } from '../logic/prefill'

// ---- Conversation ----

export async function addMessage(
  m: Pick<CoachMessage, 'profile_id' | 'role' | 'text'> & Partial<Omit<CoachMessage, 'id'>>, db: WorkoutDB = defaultDb,
): Promise<number> {
  return db.coach_messages.add({
    created_at: Date.now(), links: [], chips: [], change_id: null, topic: null, engine: null, ...m,
  })
}

/** The latest `limit` messages, oldest first. */
export async function getMessages(profileId: number, limit = 100, db: WorkoutDB = defaultDb): Promise<CoachMessage[]> {
  const rows = await db.coach_messages.where('profile_id').equals(profileId).sortBy('id')
  return rows.slice(-limit)
}

/** Clears the conversation. Decisions about routine changes are kept. */
export async function clearMessages(profileId: number, db: WorkoutDB = defaultDb) {
  await db.coach_messages.where('profile_id').equals(profileId).delete()
}

// ---- Suggestions ----

export async function saveProposal(
  profileId: number, p: ChangeProposal, source: CoachChange['source'], weekStart: number | null, db: WorkoutDB = defaultDb,
): Promise<number> {
  return db.coach_changes.add({
    ...p, profile_id: profileId, source, week_start: weekStart, status: 'proposed',
    created_at: Date.now(), decided_at: null, added_row_id: null,
  })
}

export async function getChanges(profileId: number, db: WorkoutDB = defaultDb): Promise<CoachChange[]> {
  return db.coach_changes.where('profile_id').equals(profileId).toArray()
}

export async function getWeekChanges(profileId: number, week: number, db: WorkoutDB = defaultDb): Promise<CoachChange[]> {
  return db.coach_changes.where('[profile_id+week_start]').equals([profileId, week]).toArray()
}

/**
 * Save a week's suggestions. They refresh (say, after a late-logged workout) until the user decides on one,
 * then stay as they are.
 */
export async function syncWeekProposals(profileId: number, week: number, proposals: readonly ChangeProposal[], db: WorkoutDB = defaultDb) {
  await db.transaction('rw', db.coach_changes, async () => {
    const saved = await getWeekChanges(profileId, week, db)
    if (saved.some((c) => c.status !== 'proposed')) return
    const same = saved.length === proposals.length
      && proposals.every((p, i) => JSON.stringify([p.key, p.title, p.reason, p.change])
        === JSON.stringify([saved[i].key, saved[i].title, saved[i].reason, saved[i].change]))
    if (same) return
    await db.coach_changes.bulkDelete(saved.map((c) => c.id))
    for (const p of proposals) await saveProposal(profileId, p, 'week', week, db)
  })
}

export type ApplyResult = 'applied' | 'outdated'

const CHANGE_TABLES = (db: WorkoutDB) => [db.coach_changes, db.split_day_exercises, db.exercises, db.nutrition_targets, db.profiles, db.body_weights]

/** Apply a suggestion the user accepted. Nothing changes if the routine has moved on since it was made. */
export async function acceptChange(id: number, now = Date.now(), db: WorkoutDB = defaultDb): Promise<ApplyResult> {
  return db.transaction('rw', CHANGE_TABLES(db), async () => {
    const saved = await db.coach_changes.get(id)
    if (!saved || saved.status === 'accepted') return 'outdated'
    const c = saved.change
    let addedRow: number | null = null
    let change = c
    if (c.kind === 'sets' || c.kind === 'swap') {
      const row = await db.split_day_exercises.get(c.rowId)
      if (!row || row.exercise_id !== c.exerciseId) return 'outdated'
      if (c.kind === 'sets') await updateDayExercise(c.rowId, { target_sets: c.to }, db)
      else {
        if (!(await db.exercises.get(c.toExerciseId))) return 'outdated'
        if (await inDay(db, c.dayId, c.toExerciseId)) return 'outdated'
        await db.split_day_exercises.update(c.rowId, { exercise_id: c.toExerciseId })
      }
    } else if (c.kind === 'load') {
      if (!(await inDay(db, c.dayId, c.exerciseId))) return 'outdated'
    } else if (c.kind === 'add') {
      if (!(await db.exercises.get(c.exerciseId)) || (await inDay(db, c.dayId, c.exerciseId))) return 'outdated'
      addedRow = await addDayExercise(c.dayId, c.exerciseId, db)
      await updateDayExercise(addedRow, { target_sets: c.sets, rep_min: c.repMin, rep_max: c.repMax }, db)
    } else if (c.kind === 'food') {
      if (!(await swapTarget(saved.profile_id, localDay(now), c.from, { ...c.to, mode: 'manual', from_import: c.imported || undefined }, now, db))) return 'outdated'
    } else if (c.kind === 'plan') {
      const rows = await db.split_day_exercises.bulkGet(c.ranges.map((r) => r.rowId))
      // One plan at a time. Stopping the old one also puts its rep ranges back, so check against those.
      const old = (await getChanges(saved.profile_id, db)).filter((x) => x.id !== id && x.status === 'accepted' && x.change.kind === 'plan')
      for (const [i, r] of c.ranges.entries()) if (rows[i]?.exercise_id !== r.exerciseId) return 'outdated'
      for (const o of old) await stopPlan(o, now, db)
      const ranges = await Promise.all(c.ranges.map(async (r) => {
        const row = (await db.split_day_exercises.get(r.rowId))!
        await updateDayExercise(r.rowId, { rep_min: r.to[0], rep_max: r.to[1] }, db)
        return { ...r, from: [row.rep_min, row.rep_max] as [number, number] }
      }))
      const from = new Date(now).setHours(0, 0, 0, 0)
      change = { ...c, ranges, from, until: addDays(from, 7 * c.weeks) }
    } else if (c.kind === 'plan-edit') {
      if (!(await editPlan(c.planId, { light: c.light?.to, perWeek: c.perWeek?.to }, now, db))) return 'outdated'
    } else {
      change = { ...c, from: now, until: now + c.days * DAY_MS }
    }
    await db.coach_changes.update(id, { status: 'accepted', decided_at: now, added_row_id: addedRow, change })
    return 'applied'
  })
}

/** End a plan. One cut short is marked undone; one that ran its course stays accepted. Rep ranges go back unless edited since. */
async function stopPlan(c: CoachChange, now: number, db: WorkoutDB) {
  const p = c.change as PlanChange
  for (const r of p.ranges) {
    const row = await db.split_day_exercises.get(r.rowId)
    if (row?.exercise_id === r.exerciseId && row.rep_min === r.to[0] && row.rep_max === r.to[1]) {
      await updateDayExercise(r.rowId, { rep_min: r.from[0], rep_max: r.from[1] }, db)
    }
  }
  if (p.until !== null && now < p.until) await db.coach_changes.update(c.id, { status: 'undone', decided_at: now, change: { ...p, until: now } })
}

async function editPlan(id: number, o: { light?: number[]; perWeek?: number }, now: number, db: WorkoutDB): Promise<boolean> {
  const saved = await db.coach_changes.get(id)
  const p = saved?.change
  if (saved?.status !== 'accepted' || p?.kind !== 'plan' || p.until === null || p.until <= now) return false
  await db.coach_changes.update(id, { change: { ...p, light: o.light ?? p.light, perWeek: o.perWeek ?? p.perWeek } })
  return true
}

/** The plan accepted last, running or run to its end. Null if there is none or it was stopped. */
export function latestPlan(changes: readonly CoachChange[]): CoachPlan | null {
  const c = changes.filter((x) => x.status === 'accepted' && x.change.kind === 'plan').sort((a, b) => b.decided_at! - a.decided_at!)[0]
  const p = c?.change as PlanChange | undefined
  return p?.from != null && p.until !== null ? { ...p, id: c.id, from: p.from, until: p.until } : null
}

/** Accept a proposal straight away, for buttons that are their own suggestion card. */
export async function acceptProposal(profileId: number, p: ChangeProposal, now = Date.now(), db: WorkoutDB = defaultDb): Promise<ApplyResult> {
  return db.transaction('rw', CHANGE_TABLES(db), async () => {
    const id = await saveProposal(profileId, p, 'chat', null, db)
    const result = await acceptChange(id, now, db)
    if (result === 'outdated') await db.coach_changes.delete(id)
    return result
  })
}

/** Remember a "not now", so the same idea doesn't come straight back. */
export async function skipProposal(profileId: number, p: ChangeProposal, now = Date.now(), db: WorkoutDB = defaultDb) {
  await db.transaction('rw', db.coach_changes, async () => skipChange(await saveProposal(profileId, p, 'chat', null, db), now, db))
}

async function inDay(db: WorkoutDB, dayId: number, exerciseId: number): Promise<boolean> {
  return (await db.split_day_exercises.where('split_day_id').equals(dayId).filter((r) => r.exercise_id === exerciseId).count()) > 0
}

export async function skipChange(id: number, now = Date.now(), db: WorkoutDB = defaultDb) {
  await db.coach_changes.where('id').equals(id).and((c) => c.status === 'proposed').modify({ status: 'skipped', decided_at: now })
}

/** Take back an accepted change. Edits the user has made to that slot since then are left alone. */
export async function undoChange(id: number, now = Date.now(), db: WorkoutDB = defaultDb) {
  await db.transaction('rw', CHANGE_TABLES(db), async () => {
    const saved = await db.coach_changes.get(id)
    if (!saved || saved.status !== 'accepted') return
    let change = saved.change
    if (change.kind === 'plan') return stopPlan(saved, now, db)
    if (change.kind === 'plan-edit') await editPlan(change.planId, { light: change.light?.from, perWeek: change.perWeek?.from }, now, db)
    else if (change.kind === 'sets') {
      const row = await db.split_day_exercises.get(change.rowId)
      if (row?.exercise_id === change.exerciseId && row.target_sets === change.to) {
        await updateDayExercise(change.rowId, { target_sets: change.from }, db)
      }
    } else if (change.kind === 'swap') {
      const row = await db.split_day_exercises.get(change.rowId)
      if (row?.exercise_id === change.toExerciseId) await db.split_day_exercises.update(change.rowId, { exercise_id: change.exerciseId })
    } else if (change.kind === 'add' && saved.added_row_id !== null) {
      const row = await db.split_day_exercises.get(saved.added_row_id)
      if (row?.exercise_id === change.exerciseId) await removeDayExercise(row.id, db)
    } else if (change.kind === 'food') {
      await swapTarget(saved.profile_id, localDay(now), change.to, { ...change.from, mode: change.mode, from_import: change.imported || undefined }, now, db)
    } else if (change.kind === 'light-week') {
      change = { ...change, until: Math.min(now, change.until ?? now) }
    }
    await db.coach_changes.update(id, { status: 'undone', decided_at: now, change })
  })
}

// ---- Light weeks and pre-filling ----

/** Light weeks, a running plan's included: past ones as they were, ended early or not, and the ones to come. */
export async function lightWeeks(profileId: number, db: WorkoutDB = defaultDb): Promise<{ from: number; to: number }[]> {
  const changes = await getChanges(profileId, db)
  const { showCoach } = await getSettings(db)
  return changes.flatMap(({ change: c }) => {
    if (c.kind === 'light-week' && c.until !== null) return [{ from: c.from ?? c.until - c.days * DAY_MS, to: c.until }]
    if (!showCoach || c.kind !== 'plan' || c.from === null || c.until === null) return []
    return c.light.map((w) => ({ from: addDays(c.from!, 7 * (w - 1)), to: Math.min(c.until!, addDays(c.from!, 7 * w)) })).filter((x) => x.to > x.from)
  })
}

/** Apply accepted changes to a new workout's pre-filled sets. Each one is used once, then history carries it on. */
export async function applyCoachChanges(
  plan: PrefilledExercise[], profileId: number, dayId: number | null, startedAt: number, db: WorkoutDB = defaultDb,
): Promise<PrefilledExercise[]> {
  const changes = await getChanges(profileId, db)
  if (changes.length === 0) return plan
  let out = plan
  const light = await lightWeeks(profileId, db)

  const pending = changes.filter((c) => c.status === 'accepted' && c.decided_at !== null && c.decided_at <= startedAt)
    .sort((a, b) => a.decided_at! - b.decided_at!)
  if (dayId !== null) {
    const adjustments = new Map<number, Adjustment>()
    for (const { change: c, decided_at } of pending) {
      if ((c.kind !== 'sets' && c.kind !== 'load') || c.dayId !== dayId) continue
      if (await doneSince(db, profileId, dayId, c.exerciseId, decided_at!, startedAt, light)) continue
      const cur = adjustments.get(c.exerciseId) ?? {}
      adjustments.set(c.exerciseId, c.kind === 'sets'
        ? { ...cur, workingSets: c.to } : { ...cur, load: { weight: c.to, unit: c.unit, reps: c.reps } })
    }
    if (adjustments.size > 0) out = adjustPlan(out, adjustments)
  }

  if (light.some((w) => startedAt >= w.from && startedAt < w.to)) {
    const exercises = (await db.exercises.bulkGet(out.map((p) => p.exercise_id))).filter((e) => e !== undefined)
    const s = await getSettings(db)
    out = lightenPlan(out, new Set(exercises.filter((e) => e.is_assisted).map((e) => e.id)),
      new Set(exercises.filter((e) => e.cardio).map((e) => e.id)), { lb: s.stepLb, kg: s.stepKg })
  }
  return out
}

/** Has this lift been finished on this day since `after`, outside a light week? */
async function doneSince(
  db: WorkoutDB, profileId: number, dayId: number, exerciseId: number, after: number, before: number,
  light: readonly { from: number; to: number }[],
): Promise<boolean> {
  const ws = await db.workouts.where('[profile_id+started_at]').between([profileId, after], [profileId, before])
    .filter((w) => w.ended_at !== null && w.split_day_id === dayId && !light.some((l) => w.started_at >= l.from && w.started_at < l.to))
    .primaryKeys()
  if (ws.length === 0) return false
  return (await db.workout_exercises.where('workout_id').anyOf(ws).filter((we) => we.exercise_id === exerciseId).count()) > 0
}

// ---- Weekly summary ----

export async function markWeekOpened(profileId: number, week: number, db: WorkoutDB = defaultDb) {
  await db.transaction('rw', db.coach_weeks, async () => {
    if (await db.coach_weeks.where('[profile_id+week_start]').equals([profileId, week]).count()) return
    await db.coach_weeks.add({ profile_id: profileId, week_start: week, opened_at: Date.now() })
  })
}

export async function weekOpened(profileId: number, week: number, db: WorkoutDB = defaultDb): Promise<boolean> {
  return (await db.coach_weeks.where('[profile_id+week_start]').equals([profileId, week]).count()) > 0
}
