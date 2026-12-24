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
  green: ['4a7d54', '2c5434', '142a1c'], white: ['ffffff', 'ececf0', 'b0b0bc'], gold: ['ffdf7a', 'eab52f', 'a0701a'],
}

/** What each swappable color in the sheets stands for. Clothes were given key colors by tools/player_art.py. */
const ROLES: readonly (readonly [string, (l: Look) => string])[] = [
  ...(['ffdc9c', 'ffbb82', 'cb7153', 'ed895f'] as const).map((c, i) => [c, (l: Look) => SKIN[l.skin][i]] as const),
  ['4b2927', (l) => HAIR[l.hair_color][0]],
  ...['6d3c31', '955035', 'b16740', '965137', '854333'].map((c) => [c, (l: Look) => HAIR[l.hair_color][1]] as const),
  ['4b2928', (l) => (l.skin === 'tone5' || l.skin === 'tone6' ? '140d10' : '4b2928')], // mouth
  ...['fa0100', 'fa0200', 'fa0300'].map((c, i) => [c, (l: Look) => CLOTH[l.shirt][i]] as const),
  ['fa0400', (l) => (l.shirt === 'white' || l.shirt === 'gold' ? '2a2430' : 'fff2ce')], // number and collar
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
