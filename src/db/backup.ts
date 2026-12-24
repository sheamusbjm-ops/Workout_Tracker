// Full JSON backup/restore and a flat CSV export (one row per set).
import { db as defaultDb, type WorkoutDB } from './db'
import { getActiveProfile } from './profile'
import { withProfileDefaults } from './profileDefaults'
import type { Profile } from './types'
import { toCsv } from '../logic/csv'

export const BACKUP_FORMAT = 'workout-tracker-backup'
const TABLES = [
  'profiles', 'exercises', 'splits', 'split_days', 'split_day_exercises',
  'workouts', 'workout_exercises', 'sets', 'settings', 'body_weights', 'workout_reviews',
  'foods', 'food_entries', 'nutrition_targets',
  'coach_messages', 'coach_changes', 'coach_weeks', 'health_days', 'gym_entries',
] as const
/** Tables added in later app versions: older backups don't have them. */
const ADDED_LATER: readonly string[] = ['body_weights', 'workout_reviews', 'foods', 'food_entries', 'nutrition_targets',
  'coach_messages', 'coach_changes', 'coach_weeks', 'health_days', 'gym_entries']
type TableName = (typeof TABLES)[number]

export interface Backup {
  format: typeof BACKUP_FORMAT
  version: 1
  exported_at: string
  tables: Record<TableName, unknown[]>
}

export async function exportBackup(db: WorkoutDB = defaultDb): Promise<Backup> {
  const tables = {} as Record<TableName, unknown[]>
  await db.transaction('r', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) tables[t] = await db.table(t).toArray()
  })
  return { format: BACKUP_FORMAT, version: 1, exported_at: new Date().toISOString(), tables }
}

export function validateBackup(data: unknown): Backup {
  const b = data as Partial<Backup> | null
  if (!b || b.format !== BACKUP_FORMAT) throw new Error('This file is not a SHEA backup.')
  if (b.version !== 1) throw new Error(`Unsupported backup version ${String(b.version)}.`)
  for (const t of TABLES) {
    if (ADDED_LATER.includes(t) && b.tables && !b.tables[t]) b.tables[t] = []
    if (!Array.isArray(b.tables?.[t])) throw new Error(`Backup is missing the ${t} table.`)
  }
  return b as Backup
}

/** Replace everything on this device with the backup's contents. */
export async function restoreBackup(data: unknown, db: WorkoutDB = defaultDb): Promise<{ workouts: number }> {
  const b = validateBackup(data)
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear()
      const rows = t === 'profiles' ? (b.tables[t] as Profile[]).map(withProfileDefaults) : b.tables[t]
      await db.table(t).bulkAdd(rows)
    }
  })
  return { workouts: b.tables.workouts.length }
}

export const CSV_HEADER = [
  'workout_title', 'start_time', 'end_time', 'workout_notes', 'split_day', 'exercise', 'variant', 'exercise_notes',
  'set_index', 'set_type', 'weight', 'unit', 'reps', 'rpe', 'completed',
] as const

function groupBy<T, K>(items: readonly T[], key: (t: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>()
  for (const it of items) { const k = key(it); const list = m.get(k); if (list) list.push(it); else m.set(k, [it]) }
  return m
}

/** One row per set of your finished workouts, oldest first. Times are ISO 8601 (UTC). */
export async function exportCsv(db: WorkoutDB = defaultDb): Promise<string> {
  const me = await getActiveProfile(db)
  const [workouts, wes, sets, exercises, days] = await Promise.all([
    db.workouts.orderBy('started_at').filter((w) => w.ended_at !== null && w.profile_id === me?.id).toArray(),
    db.workout_exercises.toArray(), db.sets.toArray(), db.exercises.toArray(), db.split_days.toArray(),
  ])
  const exName = new Map(exercises.map((e) => [e.id, e.name]))
  const dayName = new Map(days.map((d) => [d.id, d.label]))
  const wesByWorkout = groupBy(wes, (we) => we.workout_id)
  const setsByWe = groupBy(sets, (s) => s.workout_exercise_id)
  const rows: unknown[][] = []
  for (const w of workouts) {
    for (const we of (wesByWorkout.get(w.id) ?? []).sort((a, b) => a.position - b.position)) {
      for (const s of (setsByWe.get(we.id) ?? []).sort((a, b) => a.set_index - b.set_index)) {
        rows.push([
          w.title, new Date(w.started_at).toISOString(), w.ended_at ? new Date(w.ended_at).toISOString() : '', w.notes,
          w.split_day_id !== null ? dayName.get(w.split_day_id) ?? '' : '', exName.get(we.exercise_id) ?? '', we.variant ?? '',
          we.notes, s.set_index, s.type, s.weight, s.unit, s.reps, s.rpe, s.completed,
        ])
      }
    }
  }
  return toCsv(CSV_HEADER, rows)
}

/** Finished workouts since the last backup (drives the "time to back up" prompt). */
export async function workoutsSinceBackup(lastBackupAt: number | null, db: WorkoutDB = defaultDb): Promise<number> {
  return db.workouts.filter((w) => w.ended_at !== null && (lastBackupAt === null || w.ended_at > lastBackupAt)).count()
}

export function backupFileName(ext: 'json' | 'csv', now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `workouts-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.${ext}`
}
