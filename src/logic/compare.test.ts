import { describe, expect, it } from 'vitest'
import { bestSet, cardioTotal, compareResults, type ResultSet } from './compare'
import { fmtComparison, fmtResult } from './fmtResult'

const s = (weight: number | null, reps: number | null, more: Partial<ResultSet> = {}): ResultSet => ({ weight, reps, unit: 'lb', type: 'normal', ...more })

describe('bestSet', () => {
  it('takes the heaviest working set, then the most reps', () => {
    expect(bestSet([s(135, 8), s(155, 5), s(155, 6), s(145, 12)])).toMatchObject({ weight: 155, reps: 6 })
  })
  it('ignores warm-ups, unsaved sets and sets without reps', () => {
    expect(bestSet([s(225, 3, { type: 'warmup' }), s(200, 5, { completed: false }), s(180, 0), s(135, 8, { completed: true })])).toMatchObject({ weight: 135 })
    expect(bestSet([s(null, null), s(100, null)])).toBeNull()
    expect(bestSet([])).toBeNull()
  })
  it('counts less assistance as heavier', () => {
    expect(bestSet([s(70, 8), s(50, 6)], true)).toMatchObject({ weight: 50, reps: 6 })
  })
  it('weighs pounds against kilos when a session has both', () => {
    expect(bestSet([s(100, 5), s(60, 5, { unit: 'kg' })])).toMatchObject({ weight: 60, unit: 'kg' })
    expect(bestSet([s(100, 5), s(60, 5, { unit: 'kg' })], true)).toMatchObject({ weight: 100, unit: 'lb' })
  })
  it('goes by reps for bodyweight', () => {
    expect(fmtResult(bestSet([s(null, 8), s(null, 11)])!)).toBe('11 reps')
  })
})

describe('compareResults', () => {
  const lift = (weight: number | null, reps: number, unit: 'lb' | 'kg' = 'lb') => ({ kind: 'lift' as const, weight, reps, unit })
  it('only calls it the first time when it really is', () => {
    expect(compareResults(null, lift(135, 8))).toEqual({ kind: 'first' })
    expect(compareResults(null, lift(135, 8), null, null, true)).toEqual({ kind: 'unknown' })
  })
  it('says how the weight or the reps moved', () => {
    expect(fmtComparison(compareResults(lift(135, 8), lift(137.5, 6)), 'lb')).toBe('+2.5 lb')
    expect(fmtComparison(compareResults(lift(135, 8), lift(135, 7)), 'lb')).toBe('−1 rep')
    expect(compareResults(lift(135, 8), lift(135, 8))).toEqual({ kind: 'same' })
  })
  it('never compares what isn’t comparable', () => {
    expect(compareResults(null, lift(135, 8))).toEqual({ kind: 'first' })
    expect(compareResults(lift(50, 8, 'kg'), lift(110, 8))).toEqual({ kind: 'different', why: 'unit' })
    expect(compareResults(lift(50, 8), lift(80, 8), 'Cable 1', 'Cable 2')).toEqual({ kind: 'different', why: 'machine' })
    expect(compareResults(lift(null, 8), lift(25, 8))).toEqual({ kind: 'different', why: 'load' })
  })
  it('compares total cardio time and hides a distance it only partly knows', () => {
    const run = (sec: number, distance: number | null) => s(null, null, { duration_seconds: sec, distance })
    expect(cardioTotal([run(600, 1), run(300, null)])).toMatchObject({ seconds: 900, distance: null })
    expect(fmtComparison(compareResults(cardioTotal([run(600, 1)]), cardioTotal([run(900, 1.5)])), 'lb')).toBe('+5 min')
  })
})
