import { useLiveQuery } from 'dexie-react-hooks'
import { db as defaultDb, type WorkoutDB } from './db'

export interface AppSettings {
  /** seconds */
  defaultRest: number
  /** weight stepper increment per unit */
  stepLb: number
  stepKg: number
  /** progression increments (milestone 6) */
  incUpperLb: number
  incLowerLb: number
  incUpperKg: number
  incLowerKg: number
  /** how much a secondary muscle counts toward weekly volume */
  secondaryWeight: number
  restSound: boolean
  /** ding when a set is ticked off */
  setSound: boolean
  /** warn when a working set goes above this many reps */
  highRepLimit: number
  /** epoch ms of the last JSON backup */
  lastBackupAt: number | null
  /** prompt to back up after this many workouts */
  backupEvery: number
  /** user agreed to send barcodes to Open Food Facts (off until they say yes) */
  onlineFoodSearch: boolean
  /** AI chat with the coach: null = not asked yet. Turning it on lets training facts leave the phone. */
  aiChat: boolean | null
  /** iPhone app: when Apple Health was last synced. null = not connected. */
  healthSyncAt: number | null
  /** synced weights the user deleted (start of day), so syncing doesn't bring them back */
  healthDeletedWeights: number[]
}

export const DEFAULT_SETTINGS: AppSettings = {
  defaultRest: 120,
  stepLb: 5,
  stepKg: 2.5,
  incUpperLb: 5,
  incLowerLb: 10,
  incUpperKg: 2.5,
  incLowerKg: 5,
  secondaryWeight: 0.5,
  restSound: true,
  setSound: true,
  highRepLimit: 12,
  lastBackupAt: null,
  backupEvery: 10,
  onlineFoodSearch: false,
  aiChat: null,
  healthSyncAt: null,
  healthDeletedWeights: [],
}

export async function getSettings(db: WorkoutDB = defaultDb): Promise<AppSettings> {
  const rows = await db.settings.toArray()
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]))
  return { ...DEFAULT_SETTINGS, ...stored } as AppSettings
}

export async function setSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K], db: WorkoutDB = defaultDb) {
  await db.settings.put({ key, value })
}

export function useSettings(): AppSettings {
  return useLiveQuery(() => getSettings(), [], DEFAULT_SETTINGS)
}
