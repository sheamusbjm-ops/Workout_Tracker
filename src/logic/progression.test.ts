import { describe, expect, it } from 'vitest'
import { progressionHint, type HintSet, type ProgressionInput } from './progression'

const increments = { upperLb: 5, lowerLb: 10, upperKg: 2.5, lowerKg: 5 }
const set = (weight: number | null, reps: number, type: HintSet['type'] = 'normal', unit: HintSet['unit'] = 'lb'): HintSet => ({ weight, reps, type, unit })
const base = (lastSets: HintSet[], o: Partial<ProgressionInput> = {}): ProgressionInput =>
  ({ lastSets, repMin: 8, repMax: 12, isLower: false, isAssisted: false, increments, ...o })

describe('progressionHint', () => {
  it('suggests +5 lb for upper body when every working set hit the top of the range', () => {
    expect(progressionHint(base([set(45, 10, 'warmup'), set(22.5, 12), set(22.5, 13)])))
      .toEqual({ kind: 'increase', from: 22.5, to: 27.5, unit: 'lb', repTarget: 8 })
  })
  it('suggests +10 lb for lower body and kg increments for kg lifts', () => {
    expect(progressionHint(base([set(225, 12)], { isLower: true }))).toMatchObject({ to: 235 })
    expect(progressionHint(base([set(100, 12, 'normal', 'kg')], { isLower: true }))).toMatchObject({ to: 105, unit: 'kg' })
    expect(progressionHint(base([set(40, 12, 'normal', 'kg')]))).toMatchObject({ to: 42.5 })
  })
  it('says repeat when any working set fell short', () => {
    expect(progressionHint(base([set(100, 12), set(100, 10)])))
      .toEqual({ kind: 'repeat', weight: 100, unit: 'lb', repTarget: 12 })
  })
  it('counts drop and failure sets but ignores warm-ups and zero-rep sets', () => {
    expect(progressionHint(base([set(100, 12), set(70, 9, 'drop')])).kind).toBe('repeat')
    expect(progressionHint(base([set(100, 12), set(30, 0)])).kind).toBe('increase')
  })
  it('removes assistance for assisted lifts, never below zero', () => {
    expect(progressionHint(base([set(70, 12), set(70, 12)], { isAssisted: true }))).toMatchObject({ kind: 'increase', from: 70, to: 65 })
    expect(progressionHint(base([set(2.5, 12)], { isAssisted: true }))).toMatchObject({ to: 0 })
  })
  it('handles bodyweight and empty history', () => {
    expect(progressionHint(base([set(null, 12), set(null, 12)]))).toEqual({ kind: 'reps', repTarget: 13 })
    expect(progressionHint(base([set(null, 9)])).kind).toBe('repeat')
    expect(progressionHint(base([]))).toEqual({ kind: 'none' })
    expect(progressionHint(base([set(100, 10, 'warmup')]))).toEqual({ kind: 'none' })
  })
})
