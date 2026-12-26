// Made-up training for the stations preview and its tests. Nothing here comes from a real person.
import { EXERCISE_LIBRARY } from '../../db/exerciseLibrary'
import { addDays, dayKey, dayToDate } from '../../logic/day'
import { addSession, enroll, settle, type Session, type StationLift, type StationRecord } from '../../logic/stations'

/** One exercise with three working sets. A name that isn't in the library becomes an exercise without a muscle. */
export function lift(name: string, weight: number | null = 100, reps = 8): StationLift {
  const index = EXERCISE_LIBRARY.findIndex((e) => e.name === name)
  const e = EXERCISE_LIBRARY[index]
  const set = { weight, reps, unit: 'lb' as const, type: 'normal' as const, completed: true }
  return {
    exerciseId: index < 0 ? 10_000 + name.length : index, variant: null, sets: [set, set, set],
    exercise: { name, equipment: e?.equipment ?? 'other', cardio: e?.cardio, is_assisted: e?.is_assisted ?? false, primary_muscle: e?.primary_muscle ?? '' },
  }
}

export const WORKOUTS = {
  push: { name: 'Push', lifts: ['Bench Press (Barbell)', 'Overhead Press (Dumbbell)', 'Triceps Pushdown'] },
  pull: { name: 'Pull', lifts: ['Lat Pulldown (Cable)', 'Seated Cable Row', 'Bicep Curl (Dumbbell)'] },
  legs: { name: 'Legs', lifts: ['Squat (Barbell)', 'Leg Press (Machine)', 'Standing Calf Raise (Machine)'] },
  chest: { name: 'Chest only', lifts: ['Bench Press (Barbell)', 'Cable Fly Crossovers'] },
  abs: { name: 'Abs only', lifts: ['Hanging Knee Raise'] },
  unknown: { name: 'No muscle set', lifts: ['Mystery machine'] },
} as const
export type WorkoutKind = keyof typeof WORKOUTS

export function session(id: string, startedAt: number, kind: WorkoutKind, weight = 100, source: Session['source'] = 'shea'): Session {
  return { id, started_at: startedAt, ended_at: startedAt + 55 * 60_000, day: dayKey(startedAt), source, lifts: WORKOUTS[kind].lifts.map((n) => lift(n, weight)) }
}

const at = (day: string, hour: number) => dayToDate(day).setHours(hour, 0, 0, 0)

/** `plan` says what happened `ago` days before today. */
function build(now: number, start: number, plan: (ago: number) => WorkoutKind | 'rest' | null): StationRecord {
  const today = dayKey(now)
  let record = enroll(at(addDays(today, -start), 6))
  const sessions: Session[] = [], rest: string[] = []
  for (let ago = start; ago >= 0; ago--) {
    const what = plan(ago), day = addDays(today, -ago)
    if (what === 'rest') rest.push(day)
    // A little heavier every six weeks.
    else if (what) sessions.push(session(`${day}-${what}`, at(day, 7), what, 100 + 5 * Math.floor((start - ago) / 42)))
  }
  record = { ...record, sessions, rest }
  return settle(record, now)
}

const WEEK: (WorkoutKind | 'rest')[] = ['push', 'pull', 'legs', 'rest', 'push', 'pull', 'legs']
export interface Scenario { id: string; name: string; make: (now: number) => StationRecord }
export const SCENARIOS: readonly Scenario[] = [
  { id: 'months', name: 'Four months in', make: (now) => build(now, 120, (ago) => (ago === 0 || ago === 6 || ago % 31 === 9 ? null : WEEK[(120 - ago) % 7])) },
  { id: 'new', name: 'First day', make: (now) => enroll(now) },
  { id: 'count', name: 'One chest day short of Silver', make: (now) => build(now, 40, (ago) => (ago >= 10 && ago % 3 === 1 ? 'chest' : ago > 0 && ago < 10 ? 'rest' : null)) },
  { id: 'time', name: 'One calendar day short of Silver', make: (now) => build(now, 29, (ago) => (ago > 0 && ago % 2 === 1 ? 'chest' : ago > 0 ? 'rest' : null)) },
  { id: 'years', name: 'Three years in', make: (now) => build(now, 1100, (ago) => (ago === 0 ? null : WEEK[(1100 - ago) % 7])) },
]

export const finishNow = (record: StationRecord, kind: WorkoutKind, now: number, id: string, weight = 100): StationRecord =>
  addSession(record, session(id, now, kind, weight), now)
