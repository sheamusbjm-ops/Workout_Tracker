import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { exportBackup, restoreBackup } from './backup'
import { WorkoutDB } from './db'
import { loadGym, syncGym } from './gym'
import { ensureSeeded } from './seed'
import { finishWorkout, startWorkout, updateSet } from './session'
import { DEFAULT_SETTINGS, firstSettings, getSettings, rememberLook, setSetting } from './settings'

let db: WorkoutDB
beforeEach(async () => { db = new WorkoutDB(`s-${Math.random()}`); await ensureSeeded(db) })
afterEach(async () => { vi.unstubAllGlobals(); await db.delete() })

describe('look and features', () => {
  it('starts in Iron red with everything on, for people updating too', async () => {
    expect(await getSettings(db)).toMatchObject({ theme: 'iron', trainLayout: 'overview', showGym: true, showCoach: true })
  })

  it('comes back from a backup', async () => {
    await setSetting('theme', 'chalk', db); await setSetting('trainLayout', 'list', db)
    await setSetting('showGym', false, db); await setSetting('showCoach', false, db)
    const backup = JSON.parse(JSON.stringify(await exportBackup(db)))
    const other = new WorkoutDB(`o-${Math.random()}`)
    await restoreBackup(backup, other)
    expect(await getSettings(other)).toMatchObject({ theme: 'chalk', trainLayout: 'list', showGym: false, showCoach: false })
    await other.delete()
  })

  it('keeps what My Gym holds while it is off, and pays for workouts done meanwhile', async () => {
    const profile = (await db.profiles.toCollection().first())!
    const day = (await db.split_days.toCollection().first())!
    const train = async (at: number) => {
      const id = await startWorkout(profile.id, day.id, { startedAt: at }, db)
      const we = (await db.workout_exercises.where('workout_id').equals(id).first())!
      const s = (await db.sets.where('workout_exercise_id').equals(we.id).first())!
      await updateSet(s.id, { weight: 45, reps: 8, completed: true }, db)
      await finishWorkout(id, at + 3_600_000, db)
    }
    const t = Date.UTC(2026, 11, 1, 18)
    await train(t); await syncGym(profile.id, t + 4_000_000, db)
    await setSetting('showGym', false, db)
    await train(t + 86_400_000)
    expect((await loadGym(profile.id, db)).coins).toBe(25)
    await setSetting('showGym', true, db)
    expect(await syncGym(profile.id, t + 90_000_000, db)).toMatchObject({ coins: 25, workouts: 1 })
    expect((await loadGym(profile.id, db)).coins).toBe(50)
  })

  it('remembers the look for the first paint, and survives a broken or missing store', () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) })
    rememberLook({ ...DEFAULT_SETTINGS, theme: 'fieldhouse', showCoach: false, defaultRest: 5 })
    expect(firstSettings()).toEqual({ ...DEFAULT_SETTINGS, theme: 'fieldhouse', showCoach: false })
    store.set('shea-look', '{"showGym":"no","theme":7}')
    expect(firstSettings()).toEqual(DEFAULT_SETTINGS)
    store.set('shea-look', 'nonsense')
    expect(firstSettings()).toEqual(DEFAULT_SETTINGS)
    vi.unstubAllGlobals()
    expect(firstSettings()).toEqual(DEFAULT_SETTINGS)
  })
})
