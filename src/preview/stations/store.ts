// The preview's own memory: made-up data only, gone on reload. It never reads or writes the app's storage.
import { useEffect, useSyncExternalStore } from 'react'
import { useToday } from '../../components/useToday'
import { addDays, dayKey } from '../../logic/day'
import { logRest, removeSession, settle, undoRest, type Award, type StationRecord } from '../../logic/stations'
import { finishNow, SCENARIOS, type WorkoutKind } from './fixtures'

interface Preview { scenario: string; record: StationRecord; /** days the preview's clock runs ahead */ ahead: number; news: readonly Award[] }

const fresh = (id: string): Preview => ({ scenario: id, record: SCENARIOS.find((s) => s.id === id)!.make(Date.now()), ahead: 0, news: [] })
let state: Preview | null = null
let made = 0
const listeners = new Set<() => void>()
const get = () => (state ??= fresh(SCENARIOS[0].id))
const set = (next: Preview) => { state = next; listeners.forEach((l) => l()) }

const clock = (ahead: number) => { const d = new Date(); d.setDate(d.getDate() + ahead); return d.getTime() }
/** Change the record, and say which medals and milestones came out of it. */
function change(edit: (record: StationRecord, now: number) => StationRecord, ahead = get().ahead) {
  const before = get(), record = settle(edit(before.record, clock(ahead)), clock(ahead))
  if (record === before.record && ahead === before.ahead) return
  const had = new Set(before.record.awards.map((a) => a.key))
  set({ ...before, record, ahead, news: record.awards.filter((a) => !had.has(a.key)) })
}

export const preview = {
  scenario: (id: string) => set(fresh(id)),
  skip: (days: number) => change((r) => r, get().ahead + days),
  finish: (kind: WorkoutKind, record = false) => { made++; change((r, now) => finishNow(r, kind, now, `tap-${made}`, record ? 500 + 5 * made : 45)) },
  deleteLast: () => change((r, now) => (r.sessions.length ? removeSession(r, r.sessions.at(-1)!.id, now) : r)),
  rest: () => change(logRest),
  /** The first new medal has been looked at. */
  seen: () => { const p = get(), i = p.news.findIndex((a) => a.kind === 'medal'); set({ ...p, news: p.news.filter((_, n) => n !== i) }) },
  undoRest: (day: string) => change((r) => undoRest(r, day)),
}

export function useStations() {
  const { scenario, record, ahead, news } = useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l) } }, get)
  const real = useToday()
  // After midnight, a medal can be due without anyone training.
  useEffect(() => change((r) => r), [real])
  return { scenario, record, news, today: ahead ? dayKey(clock(ahead)) : real }
}

export const awardText = (a: Award) => (a.kind === 'pr' ? `New PR: ${a.exercise}` : `First try: ${a.exercise}`)

export const lastDays = (today: string, n: number) => Array.from({ length: n }, (_, i) => addDays(today, i - n + 1))
