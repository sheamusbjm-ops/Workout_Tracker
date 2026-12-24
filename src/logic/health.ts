// Simple reads of imported health days: how the last week compares with what is usual.
import { addDays } from './day'

export interface HealthNumbers { day: string; steps: number | null; sleep_min: number | null; resting_hr: number | null }
export type HealthMetric = 'steps' | 'sleep_min' | 'resting_hr'

export interface HealthRead { average: number; days: number; usual: number | null }

const MIN_DAYS = 4
const MIN_USUAL_DAYS = 10

/** Average over from..to, and over the 28 days before it. Null with fewer than four days of data. */
export function healthRead(days: readonly HealthNumbers[], metric: HealthMetric, from: string, to: string): HealthRead | null {
  const values = (a: string, b: string) => days.flatMap((d) => (d.day >= a && d.day <= b && d[metric] !== null ? [d[metric]] : []))
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
  const now = values(from, to)
  if (now.length < MIN_DAYS) return null
  const before = values(addDays(from, -28), addDays(from, -1))
  return { average: Math.round(mean(now)), days: now.length, usual: before.length >= MIN_USUAL_DAYS ? Math.round(mean(before)) : null }
}

export function fmtMinutes(min: number): string {
  const m = Math.round(min)
  return m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 60)}h`
}
