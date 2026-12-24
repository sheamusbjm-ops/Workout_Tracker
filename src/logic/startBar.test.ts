import { describe, expect, it } from 'vitest'
import { plateHeight, releaseStarts, titleSize } from './startBar'

describe('letting go of the plate', () => {
  it('starts past 60% of the way, however slow', () => {
    expect(releaseStarts(121, 200, 0)).toBe(true)
    expect(releaseStarts(119, 200, 0)).toBe(false)
  })
  it('starts on a quick flick, but not on a twitch or a flick back', () => {
    expect(releaseStarts(40, 200, 0.8)).toBe(true)
    expect(releaseStarts(10, 200, 2)).toBe(false)
    expect(releaseStarts(100, 200, -1)).toBe(false)
  })
  it('never starts before the bar has a size', () => expect(releaseStarts(5, 0, 1)).toBe(false))
})

it('draws taller plates for more sets, within the bar', () => {
  expect(plateHeight(3)).toBeGreaterThan(plateHeight(2))
  expect(plateHeight(9)).toBe(118)
  expect(plateHeight(0)).toBe(plateHeight(1))
})

it('shrinks long day names', () => {
  expect(titleSize('Push')).toContain('26vw')
  expect(titleSize('Shoulders')).toContain('16vw')
  expect(titleSize('Chest and triceps')).toContain('11vw')
  expect(titleSize('Kettlebellconditioning')).toContain('9vw')
})
