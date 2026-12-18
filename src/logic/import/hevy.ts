// Pure parsing of Hevy's workout_data.csv export. No database access here.
import { parseCsvRecords } from '../csv'
import type { SetType } from '../../db/types'

export const HEVY_COLUMNS = [
  'title', 'start_time', 'end_time', 'description', 'exercise_title', 'superset_id', 'exercise_notes',
  'set_index', 'set_type', 'weight_lbs', 'reps', 'distance_miles', 'duration_seconds', 'rpe',
] as const

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
}

/** "8 Dec 2026, 19:30" → epoch ms, local time. Returns null when unparseable. */
export function parseHevyDate(text: string): number | null {
  const m = /^\s*(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4}),\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*$/.exec(text)
  if (!m) return null
  const month = MONTHS[m[2].toLowerCase()]
  if (month === undefined) return null
  const d = new Date(Number(m[3]), month, Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0))
  return Number.isNaN(d.getTime()) ? null : d.getTime()
}

const SET_TYPES: Record<string, SetType> = { normal: 'normal', warmup: 'warmup', dropset: 'drop', failure: 'failure' }

export interface HevySet {
  set_index: number
  type: SetType
  /** pounds as written; null = bodyweight (empty cell) */
  weight: number | null
  reps: number | null
  rpe: number | null
  distance_miles: number | null
  duration_seconds: number | null
  superset_id: number | null
}

export interface HevyExercise {
  title: string
  notes: string
  sets: HevySet[]
}

export interface HevyWorkout {
  /** start_time + title, the de-duplication key */
  key: string
  title: string
  start: number
  end: number | null
  description: string
  exercises: HevyExercise[]
}

export interface HevyFlag {
  /** 1-based data row number (header is row 1, first data row is row 2) */
  row: number
  reason: string
}

export interface HevyParseResult {
  workouts: HevyWorkout[]
  flags: HevyFlag[]
  rowCount: number
}

function num(s: string | undefined): number | null {
  if (s === undefined || s.trim() === '') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

export function workoutKey(startText: string, title: string): string {
  return `hevy|${startText.trim()}|${title.trim()}`
}

/**
 * Group the one-row-per-set CSV into workouts → exercise blocks → sets. Flags (but keeps) odd rows:
 * zero-rep sets, unknown set types, assistance mentioned in notes. Skips rows it cannot place (bad dates).
 */
export function parseHevyCsv(text: string): HevyParseResult {
  const records = parseCsvRecords(text)
  const flags: HevyFlag[] = []
  if (records.length > 0) {
    const missing = HEVY_COLUMNS.filter((c) => !(c in records[0]))
    if (missing.includes('title') || missing.includes('start_time') || missing.includes('exercise_title')) {
      throw new Error(`This doesn't look like a Hevy export (missing ${missing.join(', ')}).`)
    }
  }
  const byKey = new Map<string, HevyWorkout>()
  records.forEach((r, i) => {
    const row = i + 2
    const start = parseHevyDate(r.start_time)
    if (start === null) { flags.push({ row, reason: `Unreadable start_time "${r.start_time}", row skipped` }); return }
    const key = workoutKey(r.start_time, r.title)
    let w = byKey.get(key)
    if (!w) {
      let end = parseHevyDate(r.end_time)
      // Overnight sessions: if the end reads earlier than the start, it was after midnight.
      while (end !== null && end < start) end += 86400_000
      w = { key, title: r.title.trim(), start, end, description: r.description?.trim() ?? '', exercises: [] }
      byKey.set(key, w)
    }
    const title = r.exercise_title.trim()
    let ex = w.exercises.at(-1)
    // Exercises are contiguous blocks; a new block starts when the title changes or set_index restarts.
    const setIndex = num(r.set_index) ?? (ex?.sets.length ?? 0)
    if (!ex || ex.title !== title || (setIndex === 0 && ex.sets.length > 0)) {
      ex = { title, notes: r.exercise_notes?.trim() ?? '', sets: [] }
      w.exercises.push(ex)
    } else if (!ex.notes && r.exercise_notes?.trim()) ex.notes = r.exercise_notes.trim()
    const rawType = (r.set_type ?? '').trim().toLowerCase()
    const type = SET_TYPES[rawType]
    if (!type) flags.push({ row, reason: `Unknown set type "${r.set_type}", imported as normal` })
    const reps = num(r.reps)
    if (reps === 0) flags.push({ row, reason: `${title}: 0 reps (kept, excluded from stats)` })
    if (/assist/i.test(r.exercise_notes ?? '') && !/assist/i.test(title)) {
      flags.push({ row, reason: `${title}: notes mention assistance ("${r.exercise_notes.trim()}"); check whether the weight is load` })
    }
    ex.sets.push({
      set_index: setIndex, type: type ?? 'normal', weight: num(r.weight_lbs), reps, rpe: num(r.rpe),
      distance_miles: num(r.distance_miles), duration_seconds: num(r.duration_seconds), superset_id: num(r.superset_id),
    })
  })
  // de-dupe identical flag reasons per exercise block so one note doesn't flag every set
  const seen = new Set<string>()
  const uniqueFlags = flags.filter((f) => (f.reason.includes('notes mention') ? !seen.has(f.reason) && seen.add(f.reason) : true))
  const workouts = [...byKey.values()].sort((a, b) => a.start - b.start)
  for (const w of workouts) for (const e of w.exercises) e.sets.sort((a, b) => a.set_index - b.set_index)
  return { workouts, flags: uniqueFlags, rowCount: records.length }
}
