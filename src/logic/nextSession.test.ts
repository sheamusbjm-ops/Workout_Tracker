import { describe, expect, it } from 'vitest'
import { nextSplitDay } from './nextSession'

const days = [
  { id: 10, position: 0, label: 'Push' },
  { id: 11, position: 1, label: 'Pull' },
  { id: 12, position: 2, label: 'Legs' },
  { id: 13, position: 3, label: 'Upper' },
  { id: 14, position: 4, label: 'Lower' },
]

describe('nextSplitDay', () => {
  it('starts at the first day with no history', () => {
    expect(nextSplitDay(days, null)?.label).toBe('Push')
  })
  it('goes to the day after the last completed one', () => {
    expect(nextSplitDay(days, 10)?.label).toBe('Pull')
    expect(nextSplitDay(days, 13)?.label).toBe('Lower')
  })
  it('wraps around after the last day', () => {
    expect(nextSplitDay(days, 14)?.label).toBe('Push')
  })
  it('uses position, not array order', () => {
    expect(nextSplitDay([...days].reverse(), 11)?.label).toBe('Legs')
  })
  it('falls back to the first day when the last day was deleted', () => {
    expect(nextSplitDay(days, 999)?.label).toBe('Push')
  })
  it('returns null for an empty split', () => {
    expect(nextSplitDay([], 1)).toBeNull()
  })
})
