// Keeps SHEA up to date with Apple Health in the iPhone app: on connecting, and each time the app is opened.
import { addDays, dayKey, dayToDate } from '../logic/day'
import { HEALTH_TYPES, readHealth, type HealthSource } from '../logic/healthSync'
import { isNativeApp } from '../platform'
import { dayStart } from './bodyweight'
import { db as defaultDb, type WorkoutDB } from './db'
import { deleteHealthImport, HEALTH_KINDS, saveHealthImport, type HealthImportResult } from './health'
import { getActiveProfile } from './profile'
import { getSettings, setSetting } from './settings'

const HISTORY_DAYS = 3650
/** Watches and rings can deliver a night days later, so each sync looks back this far again. */
const LOOK_BACK_DAYS = 14
const QUIET_MS = 15 * 60_000

/** Problems whose message can be shown as is. Anything else comes from iOS. */
export class HealthSyncError extends Error {}

async function plugin(): Promise<{ source: HealthSource }> {
  // Wrapped in an object: a Capacitor plugin returned from an async function by itself would be treated as a promise.
  const { Health } = await import('@capgo/capacitor-health')
  return { source: Health }
}

let running: Promise<unknown> = Promise.resolve()
/** One at a time, so stopping or removing never races a sync that is still saving. */
function queue<T>(job: () => Promise<T>): Promise<T> {
  const next = running.then(job, job)
  running = next.catch(() => {})
  return next
}

async function run(source: HealthSource, since: number | null, now: number, db: WorkoutDB, onProgress?: (p: number) => void): Promise<HealthImportResult> {
  const profile = await getActiveProfile(db)
  if (!profile) throw new Error('No profile yet.')
  const from = since === null ? addDays(dayKey(now), -HISTORY_DAYS) : addDays(dayKey(Math.min(since, now)), -LOOK_BACK_DAYS)
  const data = await readHealth(source, from, now, profile.unit, onProgress)
  const deleted = new Set((await getSettings(db)).healthDeletedWeights)
  data.weights = data.weights.filter((w) => !deleted.has(dayStart(dayToDate(w.day).getTime())))
  const result = await saveHealthImport(profile.id, data, new Set(HEALTH_KINDS), db)
  await setSetting('healthSyncAt', now, db)
  return result
}

/**
 * Connect, or sync now. iOS shows its permission sheet the first time only. Reads the whole history every time:
 * iOS never says when access to one more kind of data was switched on later in the Health app.
 */
export function connectHealth(onProgress?: (p: number) => void, db: WorkoutDB = defaultDb, from?: HealthSource, now = Date.now()): Promise<HealthImportResult> {
  return queue(async () => {
    const source = from ?? (await plugin()).source
    if (!(await source.isAvailable()).available) throw new HealthSyncError('Apple Health isn’t available on this device.')
    await source.requestAuthorization({ read: [...HEALTH_TYPES] })
    return run(source, null, now, db, onProgress)
  })
}

/** Quiet sync when the app is opened. Does nothing until the user has connected. */
export function autoSyncHealth(db: WorkoutDB = defaultDb, from?: HealthSource, now = Date.now()): Promise<HealthImportResult | null> {
  return queue(async () => {
    const last = (await getSettings(db)).healthSyncAt
    if (last === null || Math.abs(now - last) < QUIET_MS) return null
    // Nothing yet can mean access was refused at first, so keep trying for the full history.
    const empty = await db.health_days.count() === 0 && await db.body_weights.filter((w) => w.source === 'apple_health').count() === 0
    return run(from ?? (await plugin()).source, empty ? null : last, now, db)
  })
}

export function stopHealthSync(db: WorkoutDB = defaultDb): Promise<void> {
  return queue(() => setSetting('healthSyncAt', null, db))
}

/** Remove everything from Apple Health and stop syncing, or it would all come back on the next open. */
export function removeHealthData(profileId: number, db: WorkoutDB = defaultDb): Promise<void> {
  return queue(async () => {
    await setSetting('healthSyncAt', null, db)
    await setSetting('healthDeletedWeights', [], db)
    await deleteHealthImport(profileId, db)
  })
}

export function startHealthSync() {
  if (!isNativeApp()) return
  // Fails when the phone is locked or access was never asked for on this phone; the next open tries again.
  const sync = () => { if (document.visibilityState === 'visible') void autoSyncHealth().catch(() => {}) }
  document.addEventListener('visibilitychange', sync)
  sync()
}
