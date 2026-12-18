import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WorkoutDB } from './db'
import { ensureSeeded } from './seed'
import { commitImport, mergeExercises, planImport, UNMAPPED } from './hevyImport'
import { parseHevyCsv } from '../logic/import/hevy'

import csv from '../logic/import/fixtures/hevy_synthetic.csv?raw'
let db: WorkoutDB, profileId: number
beforeEach(async () => {
  db = new WorkoutDB(`h-${Math.random()}`); await ensureSeeded(db)
  profileId = (await db.profiles.toCollection().first())!.id
})
afterEach(async () => { await db.delete() })

async function importOnce() {
  const plan = await planImport(parseHevyCsv(csv), db)
  return { plan, result: await commitImport(plan, profileId, (k) => plan.workouts.find((w) => w.workout.key === k)!.classification.guess, db) }
}

describe('hevy import', () => {
  it('imports workouts, keeps weights exact and bodyweight as null', async () => {
    const { plan, result } = await importOnce()
    expect(plan.unmatched).toEqual([])
    expect(result).toEqual({ added: 3, skipped: 0, sets: 13, newExercises: 0 })
    const weights = (await db.sets.toArray()).map((s) => s.weight)
    expect(weights).toContain(12.5)
    expect(weights).toContain(42.5)
    expect(weights.filter((w) => w === null)).toHaveLength(3)
    const late = (await db.workouts.filter((w) => w.title.startsWith('Late night')).first())!
    expect(late.ended_at! - late.started_at).toBe(209 * 60000)
    const day = await db.split_days.get(late.split_day_id!)
    expect(day?.label).toBe('Push')
  })

  it('is idempotent on re-import', async () => {
    await importOnce()
    const again = await importOnce()
    expect(again.plan.workouts.every((w) => w.exists)).toBe(true)
    expect(again.result).toMatchObject({ added: 0, skipped: 3, sets: 0 })
    expect(await db.workouts.count()).toBe(3)
  })

  it('creates unmapped custom exercises for unknown names, matching case-insensitively', async () => {
    const text = csv.replace(/Leg Press \(Machine\)/g, 'kelso shrug (smith machine)')
    const plan = await planImport(parseHevyCsv(text), db)
    expect(plan.unmatched).toEqual(['kelso shrug (smith machine)'])
    const res = await commitImport(plan, profileId, () => null, db)
    expect(res.newExercises).toBe(1)
    const ex = (await db.exercises.where('name_key').equals('kelso shrug (smith machine)').first())!
    expect(ex).toMatchObject({ primary_muscle: UNMAPPED, equipment: 'smith', is_custom: true })
  })

  it('merges near-duplicate exercises', async () => {
    await importOnce()
    const a = (await db.exercises.where('name_key').equals('triceps pushdown').first())!
    const b = (await db.exercises.where('name_key').equals('tricep pushdown (v bar)').first())!
    await mergeExercises(a.id, b.id, db)
    expect(await db.exercises.get(b.id)).toBeUndefined()
    expect(await db.workout_exercises.where('exercise_id').equals(a.id).count()).toBeGreaterThan(0)
  })
})

import trimmed from '../logic/import/fixtures/hevy_trimmed.csv?raw'

describe('hevy import (real trimmed export)', () => {
  it('maps every exercise, guesses days, and re-imports idempotently', async () => {
    const plan = await planImport(parseHevyCsv(trimmed), db)
    expect(plan.unmatched).toEqual([])
    const guesses = Object.fromEntries(plan.workouts.map((w) => [`${w.workout.title} ${new Date(w.workout.start).getMonth() + 1}/${new Date(w.workout.start).getDate()}`, w.classification.guess]))
    expect(guesses).toEqual({
      'Morning workout ☀️ 6/17': 'Push',
      'Chest/Back 7/2': 'Upper',
      'Leg Day (No Squats) 9/11': 'Legs',
      'Pull Day 9/15': 'Pull',
      'Push 10/12': 'Push',
      'Late night workout 🌙 10/26': 'Upper',
    })
    const first = await commitImport(plan, profileId, (k) => plan.workouts.find((w) => w.workout.key === k)!.classification.guess, db)
    expect(first).toMatchObject({ added: 6, skipped: 0, sets: 73, newExercises: 0 })
    const again = await commitImport(await planImport(parseHevyCsv(trimmed), db), profileId, () => null, db)
    expect(again).toMatchObject({ added: 0, skipped: 6, sets: 0 })
  })
})
