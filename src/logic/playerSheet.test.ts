import { expect, it } from 'vitest'
import { BANDS, DEFAULT_LOOK, HAIR_COLORS, SHIRTS, SKINS } from './look'
import { paintFor, paintKey, rolePixels } from './playerSheet'

it('has one opaque color for every role and every choice', () => {
  const roles = rolePixels()
  for (const skin of SKINS) for (const hair of HAIR_COLORS) for (const shirt of SHIRTS) for (const band of BANDS) {
    const paint = paintFor({ ...DEFAULT_LOOK, skin: skin.value, hair_color: hair.value, shirt: shirt.value, band: band.value })
    expect(paint).toHaveLength(roles.size)
    for (const p of paint) expect(p >>> 24).toBe(255)
  }
})

it('repaints only for choices the moving player can show', () => {
  expect(paintKey({ ...DEFAULT_LOOK, hair: 'afro', glasses: true })).toBe(paintKey(DEFAULT_LOOK))
  expect(paintKey({ ...DEFAULT_LOOK, band: 'gold' })).not.toBe(paintKey(DEFAULT_LOOK))
})
