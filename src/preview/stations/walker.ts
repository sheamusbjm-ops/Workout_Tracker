// Draws and moves the walking player. React only hears about arrivals.
import type { Look } from '../../db/types'
import { paintFor, rolePixels } from '../../logic/playerSheet'
import art from './art/walker.png'
import { facingTo, findPath, stepFrom, type Facing, type Point } from './world'

export const FRAME = { w: 60, h: 64 } as const
const ROW: Record<Facing, number> = { down: 0, up: 1, left: 2, right: 2 }
/** Room pixels a second. */
const PACE = 135
const STEP_MS = 130

let picture: Promise<HTMLImageElement> | undefined
const load = () => (picture ??= (async () => { const i = new Image(); i.src = art; await i.decode(); return i })().catch((e) => { picture = undefined; throw e }))

/** The sheet in someone's own colors. */
async function sheetOf(look: Look): Promise<HTMLCanvasElement> {
  const image = await load(), sheet = document.createElement('canvas')
  sheet.width = image.width; sheet.height = image.height
  const pen = sheet.getContext('2d')!
  pen.drawImage(image, 0, 0)
  const data = pen.getImageData(0, 0, sheet.width, sheet.height), px = new Uint32Array(data.data.buffer), roles = rolePixels(), paint = paintFor(look)
  for (let i = 0; i < px.length; i++) { const role = roles.get(px[i]); if (role !== undefined) px[i] = paint[role] }
  pen.putImageData(data, 0, 0)
  return sheet
}

export interface Place { at: Point; facing: Facing }

export function createWalker(canvas: HTMLCanvasElement, look: Look, start: Place, calm: () => boolean, moved: (place: Place) => void) {
  const pen = canvas.getContext('2d')!
  let { at, facing } = start
  let path: Point[] = [], held: Facing | null = null, arrive: (() => void) | null = null
  let sheet: HTMLCanvasElement | null = null, tick = 0, last = 0, walked = 0, shown = '', gone = false

  function draw(frame: number) {
    canvas.style.transform = `translate(${Math.round(at.x - FRAME.w / 2)}px, ${Math.round(at.y - FRAME.h)}px)${facing === 'left' ? ' scaleX(-1)' : ''}`
    canvas.style.zIndex = String(Math.round(at.y))
    const now = `${facing} ${frame}`
    if (!sheet || now === shown) return
    shown = now
    pen.clearRect(0, 0, FRAME.w, FRAME.h)
    pen.drawImage(sheet, frame * FRAME.w, ROW[facing] * FRAME.h, FRAME.w, FRAME.h, 0, 0, FRAME.w, FRAME.h)
  }
  function rest() {
    tick = 0; walked = 0
    draw(0)
    moved({ at, facing })
    const done = arrive
    arrive = null
    done?.()
  }
  function step(now: number) {
    // After a pause, such as another tab, go on from where we were.
    const ms = Math.min(50, now - last)
    last = now; walked += ms
    let left = (PACE * ms) / 1000
    while (left > 0) {
      if (path.length === 0 && held) {
        facing = held
        const next = stepFrom(at, held)
        if (next) path = [next]
      }
      const to = path[0]
      if (!to) return rest()
      facing = facingTo(at, to)
      const away = Math.abs(to.x - at.x) + Math.abs(to.y - at.y)
      if (away <= left) { at = to; path.shift(); left -= away; if (away === 0) break } else {
        at = { x: at.x + Math.sign(to.x - at.x) * Math.min(left, Math.abs(to.x - at.x)), y: at.y + Math.sign(to.y - at.y) * Math.min(left, Math.abs(to.y - at.y)) }
        left = 0
      }
    }
    draw(Math.floor(walked / STEP_MS) % 4)
    tick = requestAnimationFrame(step)
  }
  function go() { if (!tick) { last = performance.now(); tick = requestAnimationFrame(step) } }

  void sheetOf(look).then((s) => { if (!gone) { sheet = s; draw(0) } }, () => { /* no picture: everything still works by tapping */ })
  draw(0)
  return {
    /** Walk there, turn, then say so. People who prefer no motion are there at once. */
    walkTo(to: Point, turn?: Facing, done?: () => void) {
      held = null
      path = findPath(at, to)
      arrive = () => { if (turn) { facing = turn; draw(0); moved({ at, facing }) } done?.() }
      if (calm()) { at = path.at(-1) ?? at; path = []; cancelAnimationFrame(tick); rest() } else go()
    },
    /** Arrow keys: walk that way until let go. */
    hold(way: Facing | null, done?: () => void) {
      held = way
      if (!way) return
      path = path.slice(0, 1)
      arrive = done ?? null
      if (calm()) { facing = way; at = stepFrom(at, way) ?? at; held = null; path = []; rest() } else go()
    },
    stop() { gone = true; cancelAnimationFrame(tick) },
  }
}
