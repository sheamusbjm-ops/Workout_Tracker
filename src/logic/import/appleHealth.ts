// Reads Apple Health's "Export All Health Data" file, one piece at a time so years of watch data fit on a phone.
// Only the record types below are read. Medical records, medications, cycle tracking and the rest are skipped.
import type { Unit } from '../../db/types'
import { dayKey } from '../day'
import { isZip, listZip, zipEntryBlob } from './zip'

const TYPES = {
  HKQuantityTypeIdentifierBodyMass: 'weight',
  HKQuantityTypeIdentifierBodyFatPercentage: 'fat',
  HKQuantityTypeIdentifierStepCount: 'steps',
  HKQuantityTypeIdentifierRestingHeartRate: 'rhr',
  HKCategoryTypeIdentifierSleepAnalysis: 'sleep',
} as const

export interface HealthDay { day: string; steps: number | null; sleep_min: number | null; resting_hr: number | null }
export interface HealthWeight { day: string; weight: number; unit: Unit; fat_percent: number | null }
export interface AppleHealthData { days: HealthDay[]; weights: HealthWeight[] }

const HOUR = 3_600_000
export const MAX_DAILY_STEPS = 150_000
export const MAX_SLEEP_MIN = 16 * 60

/** "2026-12-20 23:14:05 -0500" → epoch ms */
export function parseAppleDate(s: string | null): number | null {
  const m = s && /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d) ([+-])(\d\d):?(\d\d)$/.exec(s)
  if (!m) return null
  const offset = (Number(m[8]) * 60 + Number(m[9])) * 60_000 * (m[7] === '-' ? -1 : 1)
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - offset
}

/** Nights belong to the day you wake up: anything from 6 PM on counts toward the next day. */
export const sleepDay = (start: number, end: number) => dayKey((start + end) / 2 + 6 * HOUR)

/** Total minutes covered, counting overlaps (a watch and an app logging the same night) once. */
export function coveredMinutes(spans: readonly (readonly [number, number])[]): number {
  let total = 0, until = -Infinity
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
    if (b <= until) continue
    total += b - Math.max(a, until)
    until = b
  }
  return Math.round(total / 60_000)
}

export function toWeight(value: number, unit: string): { weight: number; unit: Unit } | null {
  const r = (n: number) => Math.round(n * 100) / 100
  const w: { weight: number; unit: Unit } | null = unit === 'lb' ? { weight: r(value), unit: 'lb' } : unit === 'kg' ? { weight: r(value), unit: 'kg' }
    : unit === 'g' ? { weight: r(value / 1000), unit: 'kg' } : unit === 'st' ? { weight: r(value * 14), unit: 'lb' } : null
  if (!w) return null
  const kg = w.unit === 'kg' ? w.weight : w.weight / 2.2046226218
  return kg >= 25 && kg <= 350 ? w : null
}

/** Collects records from text that arrives in arbitrary pieces. */
export class AppleHealthReader {
  private rest = ''
  /** day → hour → source → steps */
  private steps = new Map<string, Map<number, Map<number, number>>>()
  /**
   * Source name → number. Keeping the names themselves would keep the whole piece of file each was cut from,
   * which adds up to hundreds of MB.
   */
  private sources = new Map<string, number>()
  private sleep = new Map<string, [number, number][]>()
  private rhr = new Map<string, number[]>()
  private weight = new Map<string, { at: number; weight: number; unit: Unit }>()
  private fat = new Map<string, { at: number; percent: number }>()
  /** true once the file has looked like an Apple Health export */
  recognized = false

  push(chunk: string) {
    const s = this.rest + chunk
    if (!this.recognized && s.includes('<HealthData')) this.recognized = true
    let from = 0
    for (;;) {
      const at = s.indexOf('<Record ', from)
      // keep a possible half "<Record " for next time
      if (at < 0) { this.rest = s.slice(Math.max(from, s.length - 7)); return }
      const end = tagEnd(s, at)
      if (end < 0) { this.rest = s.slice(at); return }
      this.record(s, at, end)
      from = end + 1
    }
  }

  private record(s: string, at: number, end: number) {
    const tag = s.slice(at, end)
    const attr = (name: string) => {
      const k = ` ${name}="`
      const i = tag.indexOf(k)
      return i < 0 ? null : tag.slice(i + k.length, tag.indexOf('"', i + k.length))
    }
    const kind = TYPES[attr('type') as keyof typeof TYPES] as (typeof TYPES)[keyof typeof TYPES] | undefined
    if (!kind) return
    const start = parseAppleDate(attr('startDate')), stop = parseAppleDate(attr('endDate'))
    if (start === null || stop === null || stop < start) return
    if (kind === 'sleep') {
      // "Asleep", "AsleepCore", "AsleepDeep", "AsleepREM", "AsleepUnspecified"; not "InBed" or "Awake"
      if (!attr('value')?.startsWith('HKCategoryValueSleepAnalysisAsleep')) return
      const day = sleepDay(start, stop)
      const list = this.sleep.get(day)
      if (list) list.push([start, stop]); else this.sleep.set(day, [[start, stop]])
      return
    }
    const text = attr('value')
    const value = Number(text)
    if (!text || !Number.isFinite(value)) return
    const day = dayKey(start)
    if (kind === 'steps') {
      const name = attr('sourceName') ?? ''
      let source = this.sources.get(name)
      if (source === undefined) this.sources.set(name, (source = this.sources.size))
      const hour = Math.floor(start / HOUR)
      let hours = this.steps.get(day)
      if (!hours) this.steps.set(day, (hours = new Map()))
      let sources = hours.get(hour)
      if (!sources) hours.set(hour, (sources = new Map()))
      sources.set(source, (sources.get(source) ?? 0) + value)
    } else if (kind === 'rhr') {
      if (value < 25 || value > 150) return
      const list = this.rhr.get(day)
      if (list) list.push(value); else this.rhr.set(day, [value])
    } else if (kind === 'weight') {
      const w = toWeight(value, attr('unit') ?? '')
      if (w && start >= (this.weight.get(day)?.at ?? -Infinity)) this.weight.set(day, { at: start, ...w })
    } else {
      const percent = Math.round((value <= 1 ? value * 100 : value) * 10) / 10
      if (percent >= 2 && percent <= 75 && start >= (this.fat.get(day)?.at ?? -Infinity)) this.fat.set(day, { at: start, percent })
    }
  }

  finish(): AppleHealthData {
    const days = new Map<string, HealthDay>()
    const at = (day: string) => {
      let d = days.get(day)
      if (!d) days.set(day, (d = { day, steps: null, sleep_min: null, resting_hr: null }))
      return d
    }
    for (const [day, hours] of this.steps) {
      // A phone and a watch both count the same walk, so take the higher one each hour instead of adding them.
      let n = 0
      for (const sources of hours.values()) n += Math.max(...sources.values())
      if (n > 0 && n <= MAX_DAILY_STEPS) at(day).steps = Math.round(n)
    }
    for (const [day, spans] of this.sleep) {
      const min = coveredMinutes(spans)
      if (min > 0 && min <= MAX_SLEEP_MIN) at(day).sleep_min = min
    }
    for (const [day, list] of this.rhr) at(day).resting_hr = Math.round(list.reduce((a, b) => a + b, 0) / list.length)
    const byDay = (a: { day: string }, b: { day: string }) => (a.day < b.day ? -1 : 1)
    return {
      days: [...days.values()].sort(byDay),
      weights: [...this.weight].map(([day, w]) => ({ day, weight: w.weight, unit: w.unit, fat_percent: this.fat.get(day)?.percent ?? null })).sort(byDay),
    }
  }
}

/** Index of the ">" that closes the tag, ignoring any inside quotes. */
function tagEnd(s: string, at: number): number {
  let i = at
  for (;;) {
    const close = s.indexOf('>', i), quote = s.indexOf('"', i)
    if (close < 0) return -1
    if (quote < 0 || close < quote) return close
    const next = s.indexOf('"', quote + 1)
    if (next < 0) return -1
    i = next + 1
  }
}

const NOT_APPLE = 'This doesn’t look like an Apple Health export. Pick the export.zip that the Health app saved.'

/** Read an export.zip, or the export.xml inside it. `onProgress` gets 0–1. */
export async function readAppleHealth(file: Blob, onProgress: (p: number) => void = () => {}): Promise<AppleHealthData> {
  let source = file, compressed = false
  if (await isZip(file)) {
    // The main file is named in the phone's language, but it's the biggest XML and never the "cda" one.
    const main = (await listZip(file)).filter((e) => /\.xml$/i.test(e.name) && !/cda/i.test(e.name) && !e.name.startsWith('__MACOSX'))
      .sort((a, b) => b.size - a.size)[0]
    if (!main || (main.method !== 0 && main.method !== 8)) throw new Error(NOT_APPLE)
    source = await zipEntryBlob(file, main)
    compressed = main.method === 8
  }
  if (compressed && typeof DecompressionStream === 'undefined') throw new Error('Opening this file needs iOS 16.4 or newer.')
  let read = 0
  const counted = source.stream().pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
    transform(c, ctl) { read += c.byteLength; ctl.enqueue(c) },
  }))
  const bytes = compressed ? counted.pipeThrough(new DecompressionStream('deflate-raw')) : counted
  const reader = bytes.getReader()
  const decoder = new TextDecoder()
  const health = new AppleHealthReader()
  let seen = 0, breath = performance.now()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      seen += value.byteLength
      health.push(decoder.decode(value, { stream: true }))
      if (!health.recognized && seen > 1_000_000) throw new Error(NOT_APPLE)
      if (performance.now() - breath > 40) {
        onProgress(source.size ? read / source.size : 1)
        await new Promise((r) => setTimeout(r)) // let the screen update
        breath = performance.now()
      }
    }
  } catch (e) {
    void reader.cancel().catch(() => {})
    if (e instanceof TypeError) throw new Error('This file is damaged or incomplete. Try exporting it again.', { cause: e })
    throw e
  }
  if (!health.recognized) throw new Error(NOT_APPLE)
  return health.finish()
}
