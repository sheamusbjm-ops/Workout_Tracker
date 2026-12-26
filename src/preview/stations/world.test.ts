import { describe, expect, it } from 'vitest'
import { facingTo, findPath, nearestFree, spot, spotAt, SPOTS, START, stepFrom } from './world'

describe('the walkable gym', () => {
  it('has a free place in front of everything, and a way from each to each', () => {
    const places = [START, ...SPOTS.map((s) => s.stand)]
    for (const p of places) expect(nearestFree(p)).toEqual(p)
    for (const a of places) for (const b of places) {
      const path = findPath(a, b)
      if (a === b) expect(path).toEqual([])
      else expect(path.at(-1)).toEqual(b)
    }
  })
  it('walks one step at a time and never through a machine', () => {
    for (const s of SPOTS) {
      let here = START
      for (const next of findPath(START, s.stand)) {
        expect(stepFrom(here, facingTo(here, next))).toEqual(next)
        here = next
      }
    }
  })
  it('turns a tap on a machine or outside the room into a place to stand', () => {
    const bench = spot('bench-press')
    for (const p of [{ x: bench.x, y: bench.y - 20 }, { x: -50, y: 9999 }]) expect(nearestFree(nearestFree(p))).toEqual(nearestFree(p))
    const rack = spot('squat-rack')
    expect(stepFrom({ x: rack.x, y: rack.y + 10 }, 'up')).toBeNull()
  })
  it('knows what is in reach', () => {
    for (const s of SPOTS) expect(spotAt(s.stand)?.id).toBe(s.id)
    expect(spotAt(START)).toBeUndefined()
  })
})
