// The floor plan of the walkable gym and how to get around in it. No drawing here.
import type { StationId } from '../../logic/stations'

export interface Point { x: number; y: number }
export type Facing = 'down' | 'up' | 'left' | 'right'
export type SpotId = StationId | 'radio' | 'rest' | 'locker'
/** Something to walk up to. `x` is its middle and `y` the line where it meets the floor, in room pixels. */
export interface Spot extends Point { id: SpotId; w: number; h: number; stand: Point; facing: Facing }

/** The room picture. Phones see the middle of it: everything to walk up to lies between 118 and 458. */
export const ROOM = { w: 576, h: 440 } as const
const STEP = 12
const LEFT = 120, TOP = 140, COLUMNS = 29, ROWS = 25

const machine = (id: StationId, x: number, y: number): Spot => ({ id, x, y, w: 144, h: 104, stand: { x, y: y === 190 ? 212 : 356 }, facing: 'up' })
export const SPOTS: readonly Spot[] = [
  machine('squat-rack', 192, 190), machine('pull-up-bar', 384, 190), machine('bench-press', 192, 332), machine('dumbbells', 384, 332),
  { id: 'locker', x: 288, y: 126, w: 40, h: 84, stand: { x: 288, y: 140 }, facing: 'up' },
  { id: 'radio', x: 150, y: 430, w: 52, h: 50, stand: { x: 192, y: 428 }, facing: 'left' },
  { id: 'rest', x: 422, y: 428, w: 64, h: 36, stand: { x: 372, y: 428 }, facing: 'right' },
]
export const spot = (id: SpotId) => SPOTS.find((s) => s.id === id)!
export const START: Point = { x: 288, y: 308 }

/** How deep each thing is on the floor, behind its front line. */
const DEPTH = 58
const HALF_PLAYER = 12
const blocked = (p: Point) => SPOTS.some((s) => {
  const depth = s.h > 60 ? DEPTH : 26
  return Math.abs(p.x - s.x) < s.w / 2 + HALF_PLAYER && p.y > s.y - depth && p.y < s.y + 8
})

const cell = (p: Point) => ({ c: Math.max(0, Math.min(COLUMNS - 1, Math.round((p.x - LEFT) / STEP))), r: Math.max(0, Math.min(ROWS - 1, Math.round((p.y - TOP) / STEP))) })
const at = (c: number, r: number): Point => ({ x: LEFT + c * STEP, y: TOP + r * STEP })
const FREE = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLUMNS }, (_, c) => !blocked(at(c, r))))
const free = (c: number, r: number) => FREE[r]?.[c] === true

const MOVES: Record<Facing, readonly [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const WAYS = Object.keys(MOVES) as Facing[]

/** One step that way, or null when something is in the way. */
export function stepFrom(from: Point, way: Facing): Point | null {
  const { c, r } = cell(from), [dc, dr] = MOVES[way]
  return free(c + dc, r + dr) ? at(c + dc, r + dr) : null
}

/** The free place closest to a tap. */
export function nearestFree(to: Point): Point {
  let best = START, away = Infinity
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLUMNS; c++) {
    if (!free(c, r)) continue
    const p = at(c, r), d = (p.x - to.x) ** 2 + (p.y - to.y) ** 2
    if (d < away) { best = p; away = d }
  }
  return best
}

/** The shortest way there around the machines, step by step, turning as little as possible. Empty when already there. */
export function findPath(from: Point, to: Point): Point[] {
  const start = cell(nearestFree(from)), end = cell(nearestFree(to))
  const far = FREE.map((row) => row.map(() => Infinity))
  far[end.r][end.c] = 0
  const queue = [end]
  for (const q of queue) for (const way of WAYS) {
    const c = q.c + MOVES[way][0], r = q.r + MOVES[way][1]
    if (free(c, r) && far[r][c] === Infinity) { far[r][c] = far[q.r][q.c] + 1; queue.push({ c, r }) }
  }
  const path: Point[] = []
  let { c, r } = start, going: Facing | null = null
  if (far[r][c] === Infinity) return []
  while (far[r][c] > 0) {
    const closer = (way: Facing) => far[r + MOVES[way][1]]?.[c + MOVES[way][0]] === far[r][c] - 1
    going = going && closer(going) ? going : WAYS.find(closer)!
    c += MOVES[going][0]; r += MOVES[going][1]
    path.push(at(c, r))
  }
  return path
}

export const facingTo = (from: Point, to: Point): Facing =>
  (Math.abs(to.x - from.x) > Math.abs(to.y - from.y) ? (to.x > from.x ? 'right' : 'left') : to.y > from.y ? 'down' : 'up')

/** What someone standing here can use. */
export const spotAt = (p: Point): Spot | undefined => SPOTS.find((s) => Math.abs(s.stand.x - p.x) <= STEP && Math.abs(s.stand.y - p.y) <= STEP)
