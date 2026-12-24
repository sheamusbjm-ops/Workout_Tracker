import type { Unit } from '../db/types'
import { fmtWeight } from '../format'
import type { Comparison, Result } from './compare'

const minutes = (s: number) => Math.round(s / 6) / 10

export function fmtResult(r: Result, assisted = false): string {
  if (r.kind === 'cardio') {
    return `${minutes(r.seconds)} min${r.distance ? ` · ${fmtWeight(r.distance)} ${r.unit === 'kg' ? 'km' : 'mi'}` : ''}`
  }
  if (r.weight === null) return `${r.reps} ${r.reps === 1 ? 'rep' : 'reps'}`
  return `${fmtWeight(r.weight)} ${r.unit}${assisted ? ' assist' : ''} × ${r.reps}`
}

/** One plain line under a Previous vs. Current pair. */
export function fmtComparison(c: Comparison, unit: Unit, assisted = false): string {
  const signed = (n: number) => (n > 0 ? `+${fmtWeight(n)}` : `−${fmtWeight(-n)}`)
  switch (c.kind) {
    case 'first': return 'First time logged'
    case 'unknown': return 'No working sets to compare with'
    case 'same': return 'Same as last time'
    case 'different': return c.why === 'machine' ? 'Different machine, not compared' : c.why === 'unit' ? 'Different unit, not compared' : 'Bodyweight and weighted, not compared'
    case 'weight': return `${signed(c.delta)} ${unit}${assisted ? ' assistance' : ''}`
    case 'reps': return `${signed(c.delta)} ${Math.abs(c.delta) === 1 ? 'rep' : 'reps'}`
    case 'seconds': return `${signed(minutes(c.delta))} min`
  }
}

export function fmtRange(min: number, max: number): string {
  return min === max ? String(max) : `${min}–${max}`
}
