import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WorkoutDB } from './db'
import { importMeasurements, logBodyWeight } from './bodyweight'
import { isHevyMeasurementCsv, parseHevyMeasurements } from '../logic/import/measurements'
import { exportBackup, restoreBackup } from './backup'

// Same shape as the real Hevy measurement export
const CSV = '"date","weight_lbs","fat_percent","neck_in","shoulder_in","chest_in","left_bicep_in","right_bicep_in","left_forearm_in","right_forearm_in","abdomen_in","waist_in","hips_in","left_thigh_in","right_thigh_in","left_calf_in","right_calf_in"\n"9 Jun 2026, 00:00",175,,,,,,,,,,,,,,,\n"10 Jun 2026, 00:00",,,,,,,,,,,,,,,,\n'

let db: WorkoutDB
beforeEach(() => { db = new WorkoutDB(`bw-${Math.random()}`) })
afterEach(async () => { await db.delete() })

describe('bodyweight', () => {
  it('recognizes and parses the Hevy measurement export', () => {
    expect(isHevyMeasurementCsv(CSV)).toBe(true)
    expect(isHevyMeasurementCsv('"title","start_time","end_time","description","exercise_title"')).toBe(false)
    expect(parseHevyMeasurements(CSV)).toEqual([{ date: new Date(2026, 5, 9).getTime(), weight: 175, fat_percent: null }])
  })
  it('imports idempotently and keeps one entry per day', async () => {
    const rows = parseHevyMeasurements(CSV)
    expect(await importMeasurements(1, rows, db)).toEqual({ added: 1, skipped: 0 })
    expect(await importMeasurements(1, rows, db)).toEqual({ added: 0, skipped: 1 })
    await logBodyWeight(1, new Date(2026, 5, 9, 18).getTime(), 176.5, 'lb', db)
    const all = await db.body_weights.toArray()
    expect(all).toHaveLength(1)
    expect(all[0].weight).toBe(176.5)
  })
  it('restores backups made before the bodyweight table existed', async () => {
    const b = await exportBackup(db)
    delete (b.tables as Record<string, unknown>).body_weights
    await expect(restoreBackup(JSON.parse(JSON.stringify(b)), db)).resolves.toBeDefined()
  })
})
