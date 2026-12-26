import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db as defaultDb, type WorkoutDB } from './db'
import type { Memory } from '../logic/coachMemory'
import type { ThemeId, TrainLayout } from '../logic/theme'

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
  /** what SHEA remembers from chat; the person can see and delete each one */
  coachMemory: Memory[]
  /** may AI chat see that list? null = not asked. Separate from aiChat because people agreed to AI chat before it existed. */
  aiMemory: boolean | null
  theme: ThemeId
  trainLayout: TrainLayout
  /** false = "Strictly business": no My Gym anywhere. Nothing is deleted, and workouts still earn. */
  showGym: boolean
  /** false = no Coach SHEA anywhere, and nothing is sent to AI chat. Nothing is deleted. */
  showCoach: boolean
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
  coachMemory: [],
  aiMemory: null,
  theme: 'iron',
  trainLayout: 'overview',
  showGym: true,
  showCoach: true,
}

export async function getSettings(db: WorkoutDB = defaultDb): Promise<AppSettings> {
  const rows = await db.settings.toArray()
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]))
  return { ...DEFAULT_SETTINGS, ...stored } as AppSettings
}

export async function setSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K], db: WorkoutDB = defaultDb) {
  await db.settings.put({ key, value })
}

// The database answers a moment after a screen opens. These four decide what is on it, so the last known
// values are kept where they can be read at once: no flash of another theme or of something turned off.
const FIRST_PAINT = ['theme', 'trainLayout', 'showGym', 'showCoach'] as const
const CACHE_KEY = 'shea-look'

export function rememberLook(s: AppSettings) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(FIRST_PAINT.map((k) => [k, s[k]])))) } catch { /* only a cache */ }
}

export function firstSettings(): AppSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as Partial<AppSettings>
    return { ...DEFAULT_SETTINGS, ...Object.fromEntries(FIRST_PAINT.filter((k) => typeof saved[k] === typeof DEFAULT_SETTINGS[k]).map((k) => [k, saved[k]])) }
  } catch { return DEFAULT_SETTINGS }
}

/** undefined until the database has answered. */
export function useLoadedSettings(): AppSettings | undefined {
  return useLiveQuery(() => getSettings(), [])
}

export function useSettings(): AppSettings {
  const [first] = useState(firstSettings)
  return useLoadedSettings() ?? first
}
