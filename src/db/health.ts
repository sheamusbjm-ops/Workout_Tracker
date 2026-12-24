// Daily numbers imported from Apple Health. They stay on the device and never go to AI chat (see chatSnapshot).
import { db as defaultDb, type WorkoutDB } from './db'
import { dayStart } from './bodyweight'
import { dayToDate } from '../logic/day'
import type { AppleHealthData } from '../logic/import/appleHealth'

export type HealthKind = 'weight' | 'sleep' | 'steps' | 'resting_hr'
export const HEALTH_KINDS: readonly HealthKind[] = ['weight', 'sleep', 'steps', 'resting_hr']

export interface HealthImportResult { days: number; weights: number; keptWeights: number }

/**
 * Save the chosen kinds. Importing again updates earlier imports and adds nothing twice.
 * A weight you logged yourself always wins over an imported one for the same day.
 */
export async function saveHealthImport(profileId: number, data: AppleHealthData, kinds: ReadonlySet<HealthKind>, db: WorkoutDB = defaultDb): Promise<HealthImportResult> {
  return db.transaction('rw', db.health_days, db.body_weights, async () => {
    const old = new Map((await db.health_days.where('profile_id').equals(profileId).toArray()).map((d) => [d.day, d]))
    const rows = data.days.flatMap((d) => {
      const prev = old.get(d.day)
      const row = {
        ...(prev && { id: prev.id }), profile_id: profileId, day: d.day,
        steps: (kinds.has('steps') ? d.steps : null) ?? prev?.steps ?? null,
        sleep_min: (kinds.has('sleep') ? d.sleep_min : null) ?? prev?.sleep_min ?? null,
        resting_hr: (kinds.has('resting_hr') ? d.resting_hr : null) ?? prev?.resting_hr ?? null,
      }
      return row.steps === null && row.sleep_min === null && row.resting_hr === null ? [] : [row]
    })
    await db.health_days.bulkPut(rows as never)

    let weights = 0, keptWeights = 0
    if (kinds.has('weight')) {
      const mine = new Map((await db.body_weights.where('profile_id').equals(profileId).toArray()).map((w) => [w.date, w]))
      const put = data.weights.flatMap((w) => {
        const date = dayStart(dayToDate(w.day).getTime())
        const prev = mine.get(date)
        if (prev && prev.source !== 'apple_health') { keptWeights++; return [] }
        weights++
        return [{ ...(prev && { id: prev.id }), profile_id: profileId, date, weight: w.weight, unit: w.unit, fat_percent: w.fat_percent, source: 'apple_health' as const }]
      })
      await db.body_weights.bulkPut(put as never)
    }
    return { days: rows.length, weights, keptWeights }
  })
}

/** Remove everything that came from Apple Health. What you logged yourself stays. */
export async function deleteHealthImport(profileId: number, db: WorkoutDB = defaultDb) {
  await db.transaction('rw', db.health_days, db.body_weights, async () => {
    await db.health_days.where('profile_id').equals(profileId).delete()
    await db.body_weights.where('profile_id').equals(profileId).filter((w) => w.source === 'apple_health').delete()
  })
}

export async function getHealthDays(profileId: number, from: string, to: string, db: WorkoutDB = defaultDb) {
  return db.health_days.where('[profile_id+day]').between([profileId, from], [profileId, to], true, true).toArray()
}
