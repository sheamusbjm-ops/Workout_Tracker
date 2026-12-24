// Reads daily numbers straight from Apple Health in the iPhone app. Same result shape as the export file import.
// Only these five types are ever requested, and nothing is written back.
import type { Unit } from '../db/types'
import { addDays, dayKey, dayToDate } from './day'
import { coveredMinutes, MAX_DAILY_STEPS, MAX_SLEEP_MIN, sleepDay, toWeight, type AppleHealthData, type HealthDay } from './import/appleHealth'

export const HEALTH_TYPES = ['weight', 'bodyFat', 'sleep', 'steps', 'restingHeartRate'] as const
type HealthType = (typeof HEALTH_TYPES)[number]

interface Sample { value: number; startDate: string; endDate: string; sleepState?: string }

/** The part of @capgo/capacitor-health used here. */
export interface HealthSource {
  isAvailable(): Promise<{ available: boolean }>
  requestAuthorization(o: { read: HealthType[] }): Promise<unknown>
  readSamples(o: { dataType: HealthType; startDate: string; endDate: string; limit: number; ascending: boolean }): Promise<{ samples: Sample[] }>
  queryAggregated(o: { dataType: HealthType; startDate: string; endDate: string; bucket: 'day'; aggregation: 'sum' | 'average' }): Promise<{ samples: Sample[] }>
}

/** Sleep comes as thousands of short stages, so it is read this many days at a time. */
const CHUNK_DAYS = 180
/** The plugin returns 100 samples unless told otherwise. */
const LIMIT = 1_000_000
const ASLEEP = new Set(['asleep', 'rem', 'deep', 'light'])
const LB_PER_KG = 2.2046226218

const midnight = (day: string) => { const d = dayToDate(day); d.setHours(0, 0, 0, 0); return d.getTime() }
const iso = (ts: number) => new Date(ts).toISOString()

/** Everything from the day `from` until `now`. Weights come back in `unit`. */
export async function readHealth(source: HealthSource, from: string, now: number, unit: Unit, onProgress: (p: number) => void = () => {}): Promise<AppleHealthData> {
  const days = new Map<string, HealthDay>()
  const at = (day: string) => {
    let d = days.get(day)
    if (!d) days.set(day, (d = { day, steps: null, sleep_min: null, resting_hr: null }))
    return d
  }
  const range = { startDate: iso(midnight(from)), endDate: iso(now) }
  const samples = { ...range, limit: LIMIT, ascending: true }

  // Apple counts a walk recorded by both phone and watch once.
  for (const s of (await source.queryAggregated({ dataType: 'steps', ...range, bucket: 'day', aggregation: 'sum' })).samples) {
    if (s.value > 0 && s.value <= MAX_DAILY_STEPS) at(dayKey(Date.parse(s.startDate))).steps = Math.round(s.value)
  }
  for (const s of (await source.queryAggregated({ dataType: 'restingHeartRate', ...range, bucket: 'day', aggregation: 'average' })).samples) {
    if (s.value >= 25 && s.value <= 150) at(dayKey(Date.parse(s.startDate))).resting_hr = Math.round(s.value)
  }

  // In date order, so the last one of a day wins.
  const fat = new Map<string, number>()
  for (const s of (await source.readSamples({ dataType: 'bodyFat', ...samples })).samples) {
    const percent = Math.round(s.value * 10) / 10
    if (percent >= 2 && percent <= 75) fat.set(dayKey(Date.parse(s.startDate)), percent)
  }
  const weights = new Map<string, AppleHealthData['weights'][number]>()
  for (const s of (await source.readSamples({ dataType: 'weight', ...samples })).samples) {
    const day = dayKey(Date.parse(s.startDate))
    const w = toWeight(unit === 'lb' ? Math.round(s.value * LB_PER_KG * 10) / 10 : s.value, unit)
    if (w) weights.set(day, { day, ...w, fat_percent: fat.get(day) ?? null })
  }

  // The first night starts the evening before. A stage on the edge of two pieces arrives twice, and is counted once.
  const nights = new Map<string, [number, number][]>()
  const first = midnight(addDays(from, -1))
  for (let start = first; start < now;) {
    const end = Math.min(midnight(addDays(dayKey(start), CHUNK_DAYS)), now)
    const { samples: stages } = await source.readSamples({ dataType: 'sleep', startDate: iso(start), endDate: iso(end), limit: LIMIT, ascending: true })
    for (const s of stages) {
      if (!s.sleepState || !ASLEEP.has(s.sleepState)) continue
      const a = Date.parse(s.startDate), b = Date.parse(s.endDate)
      const day = sleepDay(a, b)
      if (day < from) continue // only partly read
      const list = nights.get(day)
      if (list) list.push([a, b]); else nights.set(day, [[a, b]])
    }
    onProgress((end - first) / (now - first))
    start = end
  }
  for (const [day, spans] of nights) {
    const min = coveredMinutes(spans)
    if (min > 0 && min <= MAX_SLEEP_MIN) at(day).sleep_min = min
  }

  const byDay = (a: { day: string }, b: { day: string }) => (a.day < b.day ? -1 : 1)
  return { days: [...days.values()].sort(byDay), weights: [...weights.values()].sort(byDay) }
}
