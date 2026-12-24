import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { deleteBodyWeight, logBodyWeight } from './bodyweight'
import { WorkoutDB } from './db'
import { autoSyncHealth, connectHealth, removeHealthData, stopHealthSync } from './healthSync'
import { getActiveProfile } from './profile'
import { ensureSeeded } from './seed'
import { getSettings } from './settings'
import { addDays, dayKey, dayToDate } from '../logic/day'
import { HEALTH_TYPES, type HealthSource } from '../logic/healthSync'

let db: WorkoutDB, me: number
beforeEach(async () => { db = new WorkoutDB(`hs-${Math.random()}`); await ensureSeeded(db); me = (await getActiveProfile(db))!.id })
afterEach(async () => { await db.delete() })

const NOW = new Date(2026, 11, 23, 10).getTime(), TODAY = dayKey(NOW), HOUR = 3_600_000
const at = (day: string, h: number) => { const d = dayToDate(day); d.setHours(0, 0, 0, 0); return d.getTime() + h * HOUR }

interface Fake { type: string; a: number; b: number; value: number; sleepState?: string }
/** Behaves like the plugin on iOS: samples touching the range, oldest first, 100 unless a limit is given. */
function phone(data: Fake[]) {
  const calls: { dataType: string; startDate: string }[] = [], asked: unknown[] = []
  const hits = (o: { dataType: string; startDate: string; endDate: string }) =>
    data.filter((s) => s.type === o.dataType && s.b >= Date.parse(o.startDate) && s.a < Date.parse(o.endDate)).sort((x, y) => x.a - y.a)
  const out = (s: Fake) => ({ value: s.value, startDate: new Date(s.a).toISOString(), endDate: new Date(s.b).toISOString(), sleepState: s.sleepState })
  const source: HealthSource = {
    isAvailable: async () => ({ available: true }),
    requestAuthorization: async (o) => { asked.push(o) },
    readSamples: async (o) => { calls.push(o); return { samples: hits(o).slice(0, o.limit ?? 100).map(out) } },
    queryAggregated: async (o) => {
      calls.push(o)
      const days = new Map<string, number[]>()
      for (const s of hits(o)) days.set(dayKey(s.a), [...(days.get(dayKey(s.a)) ?? []), s.value])
      return { samples: [...days].map(([d, v]) => out({ type: '', a: at(d, 0), b: at(d, 24), value: v.reduce((x, y) => x + y, 0) / (o.aggregation === 'sum' ? 1 : v.length) })) }
    },
  }
  return { source, calls, asked }
}
const night = (day: string, hours = 7): Fake[] => [
  { type: 'sleep', a: at(day, -1), b: at(day, 7), value: 0, sleepState: 'inBed' },
  { type: 'sleep', a: at(day, -1), b: at(day, 1), value: 0, sleepState: 'light' },
  { type: 'sleep', a: at(day, 0), b: at(day, hours - 1), value: 0, sleepState: 'asleep' },
  { type: 'sleep', a: at(day, 6.5), b: at(day, 6.8), value: 0, sleepState: 'awake' },
]
const point = (type: string, day: string, value: number, h = 7): Fake => ({ type, a: at(day, h), b: at(day, h), value })

describe('Apple Health sync', () => {
  it('asks only for the five types and saves them by day', async () => {
    const p = phone([...night(TODAY), point('steps', TODAY, 3000), point('steps', TODAY, 1200, 8), point('restingHeartRate', TODAY, 58),
      point('weight', TODAY, 80), point('weight', TODAY, 78.15, 8), point('bodyFat', TODAY, 18.04)])
    await connectHealth(undefined, db, p.source, NOW)
    expect(p.asked).toEqual([{ read: [...HEALTH_TYPES] }])
    expect(await db.health_days.toArray()).toMatchObject([{ day: TODAY, steps: 4200, sleep_min: 420, resting_hr: 58 }])
    expect(await db.body_weights.toArray()).toMatchObject([{ weight: 172.3, unit: 'lb', fat_percent: 18, source: 'apple_health' }])
    expect((await getSettings(db)).healthSyncAt).toBe(NOW)
  })

  it('reads years of nights without losing or doubling any', async () => {
    const days = Array.from({ length: 800 }, (_, i) => addDays(TODAY, -i))
    await connectHealth(undefined, db, phone(days.flatMap((d) => night(d))).source, NOW)
    const rows = await db.health_days.toArray()
    expect(rows.length).toBe(800)
    expect(rows.filter((r) => Math.abs(r.sleep_min! - 420) > 60)).toEqual([]) // an hour's slack for clock changes
  })

  it('catches up quietly on opening, looks back two weeks, and does not cut the first night short', async () => {
    await connectHealth(undefined, db, phone([point('steps', addDays(TODAY, -300), 5000)]).source, NOW - 5 * 24 * HOUR)
    const first = addDays(TODAY, -19), p = phone([...night(first), ...night(addDays(first, -1))])
    await autoSyncHealth(db, p.source, NOW)
    expect(p.asked).toEqual([])
    expect((await db.health_days.toArray()).filter((d) => d.sleep_min !== null)).toMatchObject([{ day: first, sleep_min: 420 }])
    expect(await autoSyncHealth(db, p.source, NOW + 60_000)).toBeNull()
  })

  it('gets the full history when access is allowed only later', async () => {
    const old = addDays(TODAY, -400), older = addDays(TODAY, -500)
    await connectHealth(undefined, db, phone([]).source, NOW)
    await autoSyncHealth(db, phone([point('steps', old, 5000)]).source, NOW + HOUR)
    expect(await db.health_days.toArray()).toMatchObject([{ day: old, steps: 5000 }])
    await connectHealth(undefined, db, phone([point('steps', old, 5000), point('restingHeartRate', older, 60)]).source, NOW + 2 * HOUR)
    expect(await db.health_days.count()).toBe(2)
  })

  it('does nothing until connected, or after stopping', async () => {
    const p = phone([point('steps', TODAY, 5000)])
    expect(await autoSyncHealth(db, p.source, NOW)).toBeNull()
    await connectHealth(undefined, db, p.source, NOW)
    await stopHealthSync(db)
    p.calls.length = 0
    expect(await autoSyncHealth(db, p.source, NOW + HOUR)).toBeNull()
    expect(p.calls).toEqual([])
    expect(await db.health_days.count()).toBe(1)
  })

  it('keeps your own weights, and never brings back one you deleted', async () => {
    const y = addDays(TODAY, -1), p = phone([point('weight', TODAY, 80), point('weight', y, 81)])
    await logBodyWeight(me, at(TODAY, 7), 175, 'lb', db)
    await connectHealth(undefined, db, p.source, NOW)
    await deleteBodyWeight((await db.body_weights.toArray()).find((w) => w.source)!.id, db)
    await autoSyncHealth(db, p.source, NOW + HOUR)
    expect((await db.body_weights.toArray()).map((w) => w.weight)).toEqual([175])
  })

  it('removing during a sync leaves nothing behind and stops syncing', async () => {
    const p = phone([point('steps', TODAY, 5000), point('weight', TODAY, 80)])
    const syncing = connectHealth(undefined, db, p.source, NOW)
    await Promise.all([syncing, removeHealthData(me, db)])
    expect([await db.health_days.count(), await db.body_weights.count(), (await getSettings(db)).healthSyncAt]).toEqual([0, 0, null])
  })

  it('a failed read changes nothing, so the next one covers the same days', async () => {
    await connectHealth(undefined, db, phone([]).source, NOW)
    const p = phone([point('steps', TODAY, 5000)])
    p.source.readSamples = async () => { throw new Error('locked') }
    await expect(autoSyncHealth(db, p.source, NOW + HOUR)).rejects.toThrow('locked')
    expect((await getSettings(db)).healthSyncAt).toBe(NOW)
    expect(await db.health_days.count()).toBe(0)
  })
})
