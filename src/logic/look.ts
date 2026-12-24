// How the player looks: the choices, their colors, and turning a look into a picture.
import { COACH_PARTS } from '../components/coachParts'
import type { Look, ProfileDetails } from '../db/types'
import type { Option } from './profile'

/** `colors` follow the role letters in coachParts: skin b c d, hair e f g, shirt i j k. `dot` is what the picker shows. */
export interface Swatch<T extends string> { value: T; label: string; dot: string; colors: readonly [string, string, string] }

const tone = (n: 1 | 2 | 3 | 4 | 5 | 6, light: string, base: string, shade: string): Swatch<Look['skin']> =>
  ({ value: `tone${n}`, label: `Skin tone ${n} of 6`, dot: base, colors: [light, base, shade] })
export const SKINS: readonly Swatch<Look['skin']>[] = [
  tone(1, '#ffe3cc', '#fbc39f', '#cf835c'), tone(2, '#fdcda0', '#f8a070', '#c46840'), tone(3, '#f0bd8a', '#cf925a', '#97602f'),
  tone(4, '#d09a68', '#a76a3c', '#734322'), tone(5, '#9c6a44', '#74452a', '#4a2917'), tone(6, '#744c36', '#503023', '#301a12'),
]

export const HAIR_COLORS: readonly Swatch<Look['hair_color']>[] = [
  { value: 'black', label: 'Black', dot: '#29242d', colors: ['#4c4450', '#29242d', '#121013'] },
  { value: 'brown', label: 'Brown', dot: '#743a1c', colors: ['#aa5c28', '#743a1c', '#301410'] },
  { value: 'blond', label: 'Blond', dot: '#dba43c', colors: ['#ffe08c', '#dba43c', '#93601f'] },
  { value: 'red', label: 'Red', dot: '#b44a20', colors: ['#ee8a48', '#b44a20', '#661f12'] },
  { value: 'gray', label: 'Gray', dot: '#a4a4b0', colors: ['#dcdce4', '#a4a4b0', '#6a6a78'] },
  { value: 'pink', label: 'Pink', dot: '#e0559a', colors: ['#ff9cc8', '#e0559a', '#8c2660'] },
]

const PALE = '#fff4e6'
const DARK = '#1a1416'
export const SHIRTS: readonly Swatch<Look['shirt']>[] = [
  { value: 'white', label: 'White', dot: '#ececf0', colors: ['#ececf0', '#b0b0bc', DARK] },
  { value: 'black', label: 'Black', dot: '#36363f', colors: ['#36363f', '#1c1c22', PALE] },
  { value: 'red', label: 'Red', dot: '#b03030', colors: ['#b03030', '#661a1e', PALE] },
  { value: 'blue', label: 'Blue', dot: '#2f5fc4', colors: ['#2f5fc4', '#1c3576', PALE] },
  { value: 'purple', label: 'Purple', dot: '#6a45bd', colors: ['#6a45bd', '#3b2470', PALE] },
  { value: 'gold', label: 'Gold', dot: '#eab52f', colors: ['#eab52f', '#a0701a', DARK] },
  { value: 'green', label: 'Green', dot: '#2c5434', colors: ['#2c5434', '#142a1c', PALE] },
]

/** Shirts that come with an earned outfit. They are worn from the wardrobe, not picked by color. */
export const EARNED_SHIRTS: readonly Swatch<Look['shirt']>[] = [
  { value: 'sky', label: 'Sky blue', dot: '#7cc4ee', colors: ['#7cc4ee', '#3f7fb0', DARK] },
  { value: 'crimson', label: 'Crimson and gold', dot: '#8c1230', colors: ['#8c1230', '#4d0a1c', '#ffd25a'] },
  { value: 'orange', label: 'Orange', dot: '#ee7426', colors: ['#ee7426', '#95400f', PALE] },
  { value: 'navy', label: 'Navy and orange', dot: '#1f2c58', colors: ['#1f2c58', '#10172f', '#ff9a4a'] },
  { value: 'ash', label: 'Gray and red', dot: '#8f8f9b', colors: ['#8f8f9b', '#55555f', '#8c1230'] },
  { value: 'onyx', label: 'Black and gold', dot: '#1e1c22', colors: ['#1e1c22', '#0f0d11', '#ffd25a'] },
]
const ALL_SHIRTS = [...SHIRTS, ...EARNED_SHIRTS]

/** Headband and shoes. Only the moving player wears them. Gold comes with the First try badge. */
export const BANDS: readonly (Option<Look['band']> & { dot: string })[] = [
  { value: 'red', label: 'Red', dot: '#cc1836' }, { value: 'blue', label: 'Blue', dot: '#2f5fc4' }, { value: 'black', label: 'Black', dot: '#36363f' },
  { value: 'white', label: 'White', dot: '#ececf0' }, { value: 'gold', label: 'Gold', dot: '#eab52f' },
]

export const BUILDS: readonly Option<Look['build']>[] = [
  { value: 'lean', label: 'Lean' }, { value: 'jacked', label: 'Jacked' },
]
export const FACES: readonly Option<Look['face']>[] = [
  { value: 'strong', label: 'Strong' }, { value: 'soft', label: 'Soft' },
]
export const HAIRS: readonly Option<Look['hair']>[] = [
  { value: 'short', label: 'Short' }, { value: 'messy', label: 'Messy' }, { value: 'curly', label: 'Curly' }, { value: 'afro', label: 'Afro' },
  { value: 'long', label: 'Long' }, { value: 'braids', label: 'Braids' }, { value: 'bun', label: 'Bun' }, { value: 'bald', label: 'Bald' },
]
export const BEARDS: readonly Option<Look['beard']>[] = [
  { value: 'none', label: 'None' }, { value: 'stubble', label: 'Stubble' }, { value: 'mustache', label: 'Mustache' }, { value: 'full', label: 'Beard' },
]

/** The player until someone creates their own. */
export const DEFAULT_LOOK: Look = {
  build: 'jacked', face: 'strong', skin: 'tone3', hair: 'short', hair_color: 'black', beard: 'none', glasses: false, shirt: 'white', band: 'red',
}

const CHOICES = { build: BUILDS, face: FACES, skin: SKINS, hair: HAIRS, hair_color: HAIR_COLORS, beard: BEARDS, shirt: ALL_SHIRTS, band: BANDS } as const

/** A saved look, with the default for anything missing or unknown (old backups, removed options). */
export function readLook(saved: Partial<Look> | null | undefined): Look {
  const look: Record<string, unknown> = { ...DEFAULT_LOOK, glasses: saved?.glasses === true }
  for (const [key, options] of Object.entries(CHOICES)) {
    const v = saved?.[key as keyof Look]
    if (options.some((o) => o.value === v)) look[key] = v
  }
  return look as unknown as Look
}

/** The design saved for the coach in an older version, when it can still give the player something new. */
export function earlierLook(p: Pick<ProfileDetails, 'player_look' | 'coach_look'>): Look | null {
  if (!p.coach_look) return null
  // The coach never had a headband, so that choice stays as it is.
  const earlier = { ...readLook(p.coach_look), band: readLook(p.player_look).band }
  return JSON.stringify(earlier) === JSON.stringify(readLook(p.player_look)) ? null : earlier
}

export function randomLook(random: () => number = Math.random): Look {
  const pick = <T,>(options: readonly { value: T }[]) => options[Math.floor(random() * options.length)].value
  return {
    build: pick(BUILDS), face: pick(FACES), skin: pick(SKINS), hair: pick(HAIRS), hair_color: pick(HAIR_COLORS),
    beard: pick(BEARDS), glasses: random() < 0.3, shirt: pick(SHIRTS), band: pick(BANDS.filter((b) => b.value !== 'gold')),
  }
}

const colorsOf = <T extends string>(options: readonly Swatch<T>[], value: T) => options.find((o) => o.value === value)!.colors

/** Color for each role letter used in coachParts. */
export function lookColors(look: Look): Record<string, string> {
  const [b, c, d] = colorsOf(SKINS, look.skin)
  const [e, f, g] = colorsOf(HAIR_COLORS, look.hair_color)
  const [i, j, k] = colorsOf(ALL_SHIRTS, look.shirt)
  return { a: '#100c0c', b, c, d, e, f, g, i, j, k, l: '#fffaf2', m: '#5a3820', n: '#e0b04a', D: '#b5524a' }
}

/** Parts to draw, back to front. */
export function lookLayers(look: Look): string[] {
  return [`body_${look.build}`, `back_${look.hair}`, `face_${look.face}`, `beard_${look.beard}`, `hair_${look.hair}`, look.glasses ? 'glasses' : '']
    .filter((name) => name in COACH_PARTS)
}

/** The cream behind a character, so dark hair and dark shirts stand out on the app's black screens. */
const BACKDROP = '#fef0e0'

const pathCache = new Map<string, [role: string, d: string][]>()
/** A part as one path per color, made of horizontal runs. */
function partPaths(name: string) {
  let paths = pathCache.get(name)
  if (!paths) {
    const byRole: Record<string, string> = {}
    COACH_PARTS[name].forEach((row, y) => {
      for (const run of row.matchAll(/([^.])\1*/g)) byRole[run[1]] = `${byRole[run[1]] ?? ''}M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`
    })
    paths = Object.entries(byRole)
    pathCache.set(name, paths)
  }
  return paths
}

export type LookView = 'face' | 'full'
const CROP: Record<LookView, string> = { face: '16 3 37 37', full: '0 0 79 79' }

/** A whole character as one image address, so a long chat repeats a picture and not hundreds of shapes. */
export function lookImage(look: Look, view: LookView): string {
  const colors = lookColors(look)
  const shapes = lookLayers(look).flatMap((name) => partPaths(name).map(([role, d]) => `<path fill="${colors[role]}" d="${d}"/>`))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${CROP[view]}" shape-rendering="crispEdges"><path fill="${BACKDROP}" d="M0 0h79v79H0z"/>${shapes.join('')}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
