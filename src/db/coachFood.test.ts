import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { exportBackup, restoreBackup } from './backup'
import { acceptProposal, getChanges, undoChange } from './coach'
import { loadSnapshot } from './coachData'
import { WorkoutDB } from './db'
import { saveTarget } from './nutrition'
import { ensureSeeded } from './seed'
import { chatSnapshot } from '../logic/coachData'
import { foodCheck } from '../logic/coachFood'
import { localDay } from '../logic/coachWeek'

const DAY = 86_400_000
const NOW = new Date(2026, 11, 24, 12).getTime()
const old = { mode: 'manual' as const, kcal: 2400, protein_g: 160, carbs_g: 260, fat_g: 75 }
let db: WorkoutDB, profileId: number

beforeEach(async () => {
  db = new WorkoutDB(`food-${Math.random()}`)
  await ensureSeeded(db)
  profileId = (await db.profiles.toCollection().first())!.id
  await db.profiles.update(profileId, { age: 30, age_at: NOW - 60 * DAY, sex: 'male', height_cm: 180, goal: 'muscle' })
  await saveTarget(profileId, localDay(NOW - 28 * DAY), old, db)
  for (let i = 27; i >= 0; i--) {
    if (i % 3 === 0) await db.body_weights.add({ profile_id: profileId, date: NOW - i * DAY, weight: 80, unit: 'kg' } as never)
    if (i > 0) await db.food_entries.add({ profile_id: profileId, day: localDay(NOW - i * DAY), logged_at: NOW - i * DAY, meal: 'lunch', name: 'Food', kcal: 2400, protein_g: 160, carbs_g: 260, fat_g: 75 } as never)
  }
})
afterEach(async () => { await db.delete() })
const check = async () => foodCheck((await loadSnapshot(NOW, db, 'food'))!.snapshot)
const target = async () => (await loadSnapshot(NOW, db))!.snapshot.nutrition.at(-1)!.target

describe('accepting a food target', () => {
  it('changes nothing until accepted, then starts today, and undo brings the old one back', async () => {
    const p = (await check()).proposal!
    expect((await target())?.kcal).toBe(2400)
    expect(await acceptProposal(profileId, p, NOW, db)).toBe('applied')
    expect(await target()).toMatchObject({ kcal: 2600, protein_g: 160, from_day: localDay(NOW) })
    expect((await loadSnapshot(NOW, db))!.snapshot.nutrition.at(-2)!.target?.kcal).toBe(2400) // history stays
    expect((await check()).status).toBe('waiting')
    await undoChange((await getChanges(profileId, db))[0].id, NOW, db)
    expect((await target())?.kcal).toBe(2400)
    expect((await check()).status).toBe('change') // the old target's days still count
  })
  it('leaves a target that moved on alone, both ways', async () => {
    const p = (await check()).proposal!
    await saveTarget(profileId, localDay(NOW), { ...old, kcal: 2500 }, db)
    expect(await acceptProposal(profileId, p, NOW, db)).toBe('outdated')
    expect((await target())?.kcal).toBe(2500)
    await saveTarget(profileId, localDay(NOW), old, db)
    await acceptProposal(profileId, p, NOW, db)
    await saveTarget(profileId, localDay(NOW), { ...old, kcal: 3000 }, db)
    for (const c of await getChanges(profileId, db)) await undoChange(c.id, NOW, db)
    expect((await target())?.kcal).toBe(3000)
  })
  it('refuses when the age turns out to be under 18', async () => {
    const p = (await check()).proposal!
    await db.profiles.update(profileId, { age: 16, age_at: NOW - 60 * DAY })
    expect((await check()).status).toBe('none')
    expect(await acceptProposal(profileId, p, NOW, db)).toBe('outdated')
    expect((await db.nutrition_targets.toArray()).map((t) => t.kcal)).toEqual([2400])
  })
  it('steps back after an eating or pregnancy message', async () => {
    await db.coach_messages.add({ profile_id: profileId, role: 'coach', text: 'x', created_at: NOW - 100 * DAY, topic: 'safety:eating' } as never)
    expect((await check()).status).toBe('careful')
  })
  it('keeps a target based on imported weights out of chat, also after a backup', async () => {
    await db.body_weights.toCollection().modify({ source: 'apple_health' } as never)
    await acceptProposal(profileId, (await check()).proposal!, NOW, db)
    const file = JSON.parse(JSON.stringify(await exportBackup(db)))
    await restoreBackup(file, db)
    const s = (await loadSnapshot(NOW, db))!.snapshot
    expect(s.nutrition.at(-1)!.target?.kcal).toBe(2600)
    expect(chatSnapshot(s).nutrition.at(-1)!.target).toBeNull()
  })
})
