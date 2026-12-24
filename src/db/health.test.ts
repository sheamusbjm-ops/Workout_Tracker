import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dayStart, logBodyWeight } from './bodyweight'
import { exportBackup, restoreBackup } from './backup'
import { loadSnapshot } from './coachData'
import { WorkoutDB } from './db'
import { deleteHealthImport, HEALTH_KINDS, saveHealthImport } from './health'
import { addEntry, saveAutoTarget } from './nutrition'
import { getActiveProfile } from './profile'
import { updateProfile } from './repo'
import { ensureSeeded } from './seed'
import { aiEngine } from '../logic/coachAi'
import { chatSnapshot, lastFullWeek } from '../logic/coachData'
import { localDay, weekSummary } from '../logic/coachWeek'
import { addDays, dayToDate } from '../logic/day'
import { healthRead } from '../logic/health'
import type { AppleHealthData } from '../logic/import/appleHealth'

let db: WorkoutDB, me: number
beforeEach(async () => { db = new WorkoutDB(`h-${Math.random()}`); await ensureSeeded(db); me = (await getActiveProfile(db))!.id })
afterEach(async () => { await db.delete() })

const NOW = Date.now(), today = localDay(NOW), ALL = new Set(HEALTH_KINDS)
/** 50 days: short sleep, high resting heart rate and odd weights in the last 14. */
const data: AppleHealthData = {
  days: Array.from({ length: 50 }, (_, i) => ({ day: addDays(today, i - 49), steps: 7654, sleep_min: i > 35 ? 333 : 450, resting_hr: i > 35 ? 77 : 60 })),
  weights: Array.from({ length: 50 }, (_, i) => ({ day: addDays(today, i - 49), weight: 191.7, unit: 'lb' as const, fat_percent: 18.3 })),
}

describe('health import', () => {
  it('adds nothing twice and keeps weights logged by hand', async () => {
    await logBodyWeight(me, dayToDate(addDays(today, -3)).getTime(), 185, 'lb', db)
    expect(await saveHealthImport(me, data, ALL, db)).toEqual({ days: 50, weights: 49, keptWeights: 1 })
    await saveHealthImport(me, data, ALL, db)
    expect(await db.health_days.count()).toBe(50)
    expect(await db.body_weights.count()).toBe(50)
    expect((await db.body_weights.toArray()).filter((w) => !w.source).map((w) => w.weight)).toEqual([185])
  })

  it('imports only the chosen kinds, and a later import does not erase the others', async () => {
    await saveHealthImport(me, data, new Set(['sleep']), db)
    expect(await db.body_weights.count()).toBe(0)
    expect(await db.health_days.toCollection().first()).toMatchObject({ steps: null, resting_hr: null, sleep_min: 450 })
    await saveHealthImport(me, data, new Set(['steps']), db)
    expect(await db.health_days.toCollection().first()).toMatchObject({ steps: 7654, sleep_min: 450 })
  })

  it('removes only what was imported; editing a weight makes it yours', async () => {
    await saveHealthImport(me, data, ALL, db)
    await logBodyWeight(me, NOW, 186, 'lb', db)
    await deleteHealthImport(me, db)
    expect(await db.health_days.count()).toBe(0)
    expect((await db.body_weights.toArray()).map((w) => [w.date, w.weight])).toEqual([[dayStart(NOW), 186]])
  })

  it('is in the backup', async () => {
    await saveHealthImport(me, data, ALL, db)
    const file = JSON.parse(JSON.stringify(await exportBackup(db)))
    const other = new WorkoutDB(`h2-${Math.random()}`)
    await restoreBackup(file, other)
    expect(await other.health_days.toArray()).toEqual(await db.health_days.toArray())
    await other.delete()
  })

  it('shows up in the weekly summary', async () => {
    await saveHealthImport(me, data, ALL, db)
    const s = (await loadSnapshot(NOW, db))!.snapshot
    const text = JSON.stringify(weekSummary(s, lastFullWeek(NOW)))
    expect(text).toMatch(/You slept [5-7]h/)
    expect(text).toContain('Apple Health')
  })

  it('never reaches AI chat, not even through a food target', async () => {
    await updateProfile(me, { age: 30, age_at: NOW, sex: 'male', height_cm: 180, goal: 'muscle', activity: 'light', training_days: 4 }, db)
    await saveHealthImport(me, data, ALL, db)
    expect(await saveAutoTarget(me, addDays(today, -20), db)).toBe(true)
    const target = (await db.nutrition_targets.toCollection().first())!
    for (let i = 1; i < 15; i++) await addEntry({ profile_id: me, day: addDays(today, -i), meal: 'lunch', food_ref: null, name: 'Rice', quantity: 1, serving_label: 'plate', kcal: 2500, protein_g: 111, carbs_g: 300, fat_g: 70 }, db)
    const { snapshot } = (await loadSnapshot(NOW, db))!
    expect(snapshot.health.length).toBeGreaterThan(40)
    for (const text of ['how much do I weigh?', 'am I eating enough protein?', 'how is my sleep?', 'how was my week?', 'how recovered am I?', 'help me lose weight']) {
      const fetcher = vi.fn(async () => new Response(JSON.stringify({ reply: 'ok' })))
      // the full snapshot on purpose: the engine itself must hold the line
      await aiEngine('https://example.com', fetcher as never).reply({ text, snapshot, history: [], lastTopic: null })
      const body = (fetcher.mock.calls[0] as unknown as [string, { body: string }])[1].body
      for (const secret of ['191.7', '7654', '333', '5h 33m', '77', '18.3', String(target.kcal), `${target.protein_g} g`]) {
        expect(body, `"${text}" sent ${secret}`).not.toContain(secret)
      }
    }
    expect(chatSnapshot(snapshot)).toMatchObject({ health: [], bodyweights: [], healthLeftOut: true })
  })
})

describe('healthRead', () => {
  it('needs enough days and compares with the four weeks before', () => {
    expect(healthRead(data.days, 'sleep_min', addDays(today, -2), today)).toBeNull()
    expect(healthRead(data.days, 'resting_hr', addDays(today, -13), addDays(today, -7))).toEqual({ average: 77, days: 7, usual: 60 })
  })
})
