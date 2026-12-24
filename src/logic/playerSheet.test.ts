import { expect, it } from 'vitest'
import { BANDS, DEFAULT_LOOK, HAIR_COLORS, SHIRTS, SKINS } from './look'
import { CELL, paintFor, paintKey, refine, rolePixels, sameAsBefore, wholePixels } from './playerSheet'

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

const RED = 0xff2040c0, DARK = 0xff201010
it('draws four fine pixels for each one and rounds the steps', () => {
  // a dark stair on nothing: the inner corner fills in, the outer corner is cut
  const out = refine(Uint32Array.from([DARK, 0, 0, DARK, DARK, 0, DARK, DARK, DARK]), 3, 3)
  expect(out).toHaveLength(36)
  const at = (x: number, y: number) => out[y * 6 + x]
  expect([at(0, 0), at(5, 0)]).toEqual([DARK, 0])
  expect([at(3, 2), at(2, 1)]).toEqual([0, DARK])
})
it('lights the top left edge of a shape, shades the bottom right and leaves the middle', () => {
  const out = refine(new Uint32Array(9).fill(RED), 3, 3), light = (v: number) => (v & 255) + ((v >> 8) & 255) + ((v >> 16) & 255)
  expect(out[2 * 6 + 2]).toBe(RED)
  expect(light(out[0])).toBeGreaterThan(light(RED))
  expect(light(out[35])).toBeLessThan(light(RED))
  for (const v of out) expect(v >>> 24).toBe(255)
})
it('uses whole screen pixels', () => {
  expect([wholePixels(1573, 320), wholePixels(1049, 320), wholePixels(90, 320)]).toEqual([5, 3, 1])
  expect([wholePixels(495, 136), wholePixels(495, 136, true)]).toEqual([4, 3])
})

it('finds the frames that look like the one before them', () => {
  const sheet = new Uint32Array(CELL.w * CELL.columns * CELL.h * (CELL.frames / CELL.columns))
  // one pixel in frame 9, so frames 9 and 10 differ from the one before
  sheet[CELL.h * CELL.w * CELL.columns + CELL.w + 5] = 1
  expect(sameAsBefore(sheet).flatMap((same, i) => (same ? [] : [i]))).toEqual([9, 10])
})
