// The animated player: which sheet shows what, and which colors to swap for a person's choices. No drawing here.
import type { Look } from '../db/types'

/** Only things SHEA really knows happened. `idle` is a glance at the watch, between and after them. */
export type Act = 'train' | 'eat' | 'check-in' | 'idle'
/** Sheets are 8 by 6 cells of 160 by 80 pixels, 48 frames. */
export const CELL = { w: 160, h: 80, columns: 8, frames: 48, ms: 80 } as const
/** One clear frame each, for people who prefer no motion. */
export const STILL: Record<Act, number> = { train: 10, eat: 20, 'check-in': 24, idle: 20 }
export const SAID: Record<Act, string> = {
  train: 'You finished a workout today.', eat: 'You logged food today.', 'check-in': 'You checked in after training today.', idle: '',
}

type Four = readonly [string, string, string, string]
const SKIN: Record<Look['skin'], Four> = {
  tone1: ['ffe3cc', 'fbc39f', 'cf835c', 'f09a80'], tone2: ['ffdc9c', 'ffbb82', 'cb7153', 'ed895f'], tone3: ['f0bd8a', 'cf925a', '97602f', 'c0714a'],
  tone4: ['d09a68', 'a76a3c', '734322', '96502f'], tone5: ['9c6a44', '74452a', '4a2917', '6b3722'], tone6: ['744c36', '503023', '301a12', '4d2519'],
}
const HAIR: Record<Look['hair_color'], readonly [string, string]> = {
  black: ['29242d', '4c4450'], brown: ['4b2927', '965137'], blond: ['dba43c', 'ffe08c'], red: ['b44a20', 'ee8a48'], gray: ['a4a4b0', 'dcdce4'], pink: ['e0559a', 'ff9cc8'],
}
const CLOTH: Record<Look['shirt'], readonly [string, string, string]> = {
  red: ['ff4c45', 'cc1836', '841c35'], blue: ['5f8cec', '2f5fc4', '1c3576'], black: ['55555f', '36363f', '1c1c22'], purple: ['9470e4', '6a45bd', '3b2470'],
  sky: ['a6dcfa', '7cc4ee', '3f7fb0'], crimson: ['b8284a', '8c1230', '4d0a1c'], orange: ['ff9a4a', 'ee7426', '95400f'],
  navy: ['34457e', '1f2c58', '10172f'], ash: ['b2b2bc', '8f8f9b', '55555f'], onyx: ['3a3740', '1e1c22', '0f0d11'],
  green: ['4a7d54', '2c5434', '142a1c'], white: ['ffffff', 'ececf0', 'b0b0bc'], gold: ['ffdf7a', 'eab52f', 'a0701a'],
}

const NUMBER: Partial<Record<Look['shirt'], string>> = {
  white: '2a2430', gold: '2a2430', sky: '1c3576', crimson: 'ffd25a', navy: 'ff9a4a', ash: '8c1230', onyx: 'ffd25a',
}

/** The color part of the way from dark to light. Above 1 goes past light. */
const between = ([dark, light]: readonly [string, string], t: number) => [0, 2, 4].map((i) => {
  const a = parseInt(dark.slice(i, i + 2), 16), b = parseInt(light.slice(i, i + 2), 16)
  return Math.max(0, Math.min(255, Math.round(a + (b - a) * t))).toString(16).padStart(2, '0')
}).join('')

/** What each swappable color in the sheets stands for. Clothes were given key colors by tools/player_art.py. */
const ROLES: readonly (readonly [string, (l: Look) => string])[] = [
  ...(['ffdc9c', 'ffbb82', 'cb7153', 'ed895f'] as const).map((c, i) => [c, (l: Look) => SKIN[l.skin][i]] as const),
  ['4b2927', (l) => HAIR[l.hair_color][0]],
  // The sheets shade the hair in five steps between its dark and light color, and one a little lighter still.
  ...([['6d3c31', 0.45], ['854333', 0.65], ['955035', 0.85], ['965137', 0.9], ['b16740', 1.3]] as const)
    .map(([c, t]) => [c, (l: Look) => between(HAIR[l.hair_color], t)] as const),
  ['4b2928', (l) => (l.skin === 'tone5' || l.skin === 'tone6' ? '140d10' : '4b2928')], // mouth
  ...['fa0100', 'fa0200', 'fa0300'].map((c, i) => [c, (l: Look) => CLOTH[l.shirt][i]] as const),
  ['fa0400', (l) => NUMBER[l.shirt] ?? 'fff2ce'], // number and collar
  ...['fa0109', 'fa0209', 'fa0309'].map((c, i) => [c, (l: Look) => CLOTH[l.band][i]] as const),
]

/** A color as one little-endian pixel of canvas data, fully opaque. */
const pixel = (hex: string) => {
  const n = parseInt(hex, 16)
  return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0
}
export const rolePixels = (): Map<number, number> => new Map(ROLES.map(([c], i) => [pixel(c), i]))
/** The pixel for each role, in the order of rolePixels(). */
export const paintFor = (look: Look): number[] => ROLES.map(([, to]) => pixel(to(look)))
export const paintKey = (l: Look) => [l.skin, l.hair_color, l.shirt, l.band].join()

/** For each frame of a sheet: does it look exactly like the one before it? Those need no drawing, which saves battery. */
export function sameAsBefore(sheet: Uint32Array): boolean[] {
  const wide = CELL.w * CELL.columns
  const start = (frame: number) => Math.floor(frame / CELL.columns) * CELL.h * wide + (frame % CELL.columns) * CELL.w
  return Array.from({ length: CELL.frames }, (_, frame) => {
    const a = start(frame), b = start((frame + CELL.frames - 1) % CELL.frames)
    for (let y = 0; y < CELL.h; y++) for (let x = 0; x < CELL.w; x++) if (sheet[a + y * wide + x] !== sheet[b + y * wide + x]) return false
    return true
  })
}

const sum = (v: number) => (v & 255) + ((v >> 8) & 255) + ((v >> 16) & 255)
const toward = (v: number, to: number, t: number) => {
  let out = 0xff000000
  for (const s of [0, 8, 16]) { const c = (v >> s) & 255; out |= Math.round(c + (to - c) * t) << s }
  return out >>> 0
}

/** Draws a frame with four fine pixels for each of its own: rounds the steps on slopes (the Scale2x rule), then puts a
 *  thin edge of light at the top left of each shape and of shade at the bottom right, inside the dark outline. */
export function refine(from: Uint32Array, w: number, h: number): Uint32Array {
  const W = w * 2, H = h * 2, big = new Uint32Array(W * H)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, e = from[i], o = y * 2 * W + x * 2
    const up = y > 0 ? from[i - w] : e, down = y < h - 1 ? from[i + w] : e, left = x > 0 ? from[i - 1] : e, right = x < w - 1 ? from[i + 1] : e
    const slope = up !== down && left !== right
    big[o] = slope && left === up ? left : e
    big[o + 1] = slope && up === right ? right : e
    big[o + W] = slope && left === down ? left : e
    big[o + W + 1] = slope && down === right ? right : e
  }
  // Outline or nothing there: where a shape ends.
  const edge = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || big[y * W + x] >>> 24 === 0 || sum(big[y * W + x]) < 110
  const out = big.slice()
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = big[y * W + x]
    if (v >>> 24 === 0 || sum(v) < 200) continue
    const lit = edge(x, y - 1) || edge(x - 1, y), dim = edge(x, y + 1) || edge(x + 1, y)
    if (lit !== dim) out[y * W + x] = lit ? toward(v, 255, 0.22) : toward(v, 0, 0.16)
  }
  return out
}

/** Whole screen pixels for each fine pixel, because uneven sizes make pixel art look torn. The nearest size to filling
 *  `width`, or with `fit` the largest that shows all of it. */
export const wholePixels = (width: number, columns: number, fit = false) => Math.max(1, (fit ? Math.floor : Math.round)(width / columns))
