import { parseCsvRecords } from '../csv'
import { parseHevyDate } from './hevy'

export interface MeasurementRow { date: number; weight: number; fat_percent: number | null }

export function isHevyMeasurementCsv(text: string): boolean {
  const header = text.replace(/^\ufeff/, '').split(/\r?\n/, 1)[0] ?? ''
  return /"?date"?\s*,\s*"?weight_lbs"?/.test(header) && !header.includes('exercise_title')
}

/** Hevy measurement_data.csv → bodyweight entries (pounds). Rows without a weight are skipped. */
export function parseHevyMeasurements(text: string): MeasurementRow[] {
  return parseCsvRecords(text).flatMap((r) => {
    const date = parseHevyDate(r.date ?? '')
    const weight = Number(r.weight_lbs)
    if (date === null || !r.weight_lbs?.trim() || !Number.isFinite(weight) || weight <= 0) return []
    const fat = Number(r.fat_percent)
    return [{ date, weight, fat_percent: r.fat_percent?.trim() && Number.isFinite(fat) ? fat : null }]
  })
}
