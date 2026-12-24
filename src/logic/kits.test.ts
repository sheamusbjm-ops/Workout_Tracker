import { describe, expect, it } from 'vitest'
import { kitEarned, KITS, newKits, wear, wornKit } from './kits'
import { DEFAULT_LOOK, lookImage, randomLook, readLook, SHIRTS } from './look'
import { paintFor } from './playerSheet'

const ids = (workouts: number, ...badges: ('pr' | 'streak' | 'first')[]) => KITS.filter((k) => kitEarned(k, { workouts, badges })).map((k) => k.id)

describe('wardrobe', () => {
  it('starts with three outfits and adds one for each badge and room', () => {
    expect(ids(0)).toEqual(['classic', 'court', 'blackout'])
    expect(ids(9, 'pr')).toEqual(['classic', 'court', 'blackout', 'record'])
    expect(ids(50, 'pr', 'streak', 'first')).toHaveLength(KITS.length)
  })
  it('tells what is new once', () => {
    expect(newKits({ workouts: 10, badges: ['pr', 'first'] }, { workouts: 1, badges: ['pr'] }).map((k) => k.id)).toEqual(['record', 'regular'])
    expect(newKits({ workouts: 11, badges: ['pr'] }, { workouts: 1, badges: [] })).toEqual([])
  })
  it('changes only the shirt, headband and shoes, and survives being saved', () => {
    const me = { ...DEFAULT_LOOK, hair: 'braids', glasses: true, skin: 'tone5' } as const
    for (const k of KITS) {
      const on = wear(me, k)
      expect({ ...on, shirt: me.shirt, band: me.band }).toEqual(me)
      expect(readLook(on)).toEqual(on)
      expect(wornKit(on)).toBe(k)
      expect(paintFor(on).every((p) => p >>> 24 === 255)).toBe(true)
    }
    expect(new Set(KITS.map((k) => lookImage(wear(me, k), 'full'))).size).toBe(KITS.length)
  })
  it('takes no color away: every shirt from before is still free to pick, and earned ones never come up by chance', () => {
    expect(SHIRTS.map((s) => s.value)).toEqual(['white', 'black', 'red', 'blue', 'purple', 'gold', 'green'])
    for (let i = 0; i < 50; i++) expect(SHIRTS.map((s) => s.value)).toContain(randomLook().shirt)
  })
})
