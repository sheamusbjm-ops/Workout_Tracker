import { db as defaultDb, type WorkoutDB } from './db'
import { getSettings, setSetting } from './settings'
import type { Unit } from './types'
import type { MeasurementRow } from '../logic/import/measurements'

export function dayStart(ts: number): number {
  const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime()
}

/** Record (or replace) the bodyweight for a day. */
export async function logBodyWeight(profileId: number, date: number, weight: number, unit: Unit, db: WorkoutDB = defaultDb) {
  const day = dayStart(date)
  await db.transaction('rw', db.body_weights, async () => {
    const existing = await db.body_weights.where('[profile_id+date]').equals([profileId, day]).first()
    if (existing) await db.body_weights.update(existing.id, { weight, unit, source: undefined })
    else await db.body_weights.add({ profile_id: profileId, date: day, weight, unit, fat_percent: null })
  })
}

export async function deleteBodyWeight(id: number, db: WorkoutDB = defaultDb) {
  await db.transaction('rw', db.body_weights, db.settings, async () => {
    const row = await db.body_weights.get(id)
    if (row?.source === 'apple_health') {
      await setSetting('healthDeletedWeights', [...(await getSettings(db)).healthDeletedWeights, row.date], db)
    }
    await db.body_weights.delete(id)
  })
}

/** Import Hevy measurements; days that already have an entry are skipped. */
export async function importMeasurements(profileId: number, rows: MeasurementRow[], db: WorkoutDB = defaultDb) {
  let added = 0, skipped = 0
  await db.transaction('rw', db.body_weights, async () => {
    for (const r of rows) {
      const day = dayStart(r.date)
      if (await db.body_weights.where('[profile_id+date]').equals([profileId, day]).count()) { skipped++; continue }
      await db.body_weights.add({ profile_id: profileId, date: day, weight: r.weight, unit: 'lb', fat_percent: r.fat_percent })
      added++
    }
  })
  return { added, skipped }
}
