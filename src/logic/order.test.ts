import { describe, expect, it } from 'vitest'
import { move, renumber } from './order'

describe('move', () => {
  it('moves up and down', () => {
    expect(move(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b'])
    expect(move(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c'])
  })
  it('ignores moves past either end', () => {
    expect(move(['a', 'b'], 0, -1)).toEqual(['a', 'b'])
    expect(move(['a', 'b'], 1, 1)).toEqual(['a', 'b'])
  })
})

describe('renumber', () => {
  it('returns only rows whose position changed', () => {
    const rows = [{ id: 1, position: 0 }, { id: 3, position: 2 }, { id: 2, position: 1 }]
    expect(renumber(rows)).toEqual([{ id: 3, position: 1 }, { id: 2, position: 2 }])
  })
})
