// Draws and moves the walking player. React only hears about arrivals.
import type { Look } from '../../db/types'
import { paintFor, rolePixels } from '../../logic/playerSheet'
import band from './art/walk-band.png'
import front from './art/walk-front.png'
import body from './art/walk-jacked-body.png'
import waves from './art/walk-messy-hair.png'
import short from './art/walk-short-hair.png'
import { canvasOf, density, picture, sharp } from './sharp'
import { facingTo, findPath, stepFrom, type Facing, type Point } from './world'

/** ChatGPT's Gym world 01, the approved Player 03 in the room. Only these two are drawn so far. */
export type Style = 'waves' | 'headband'
const LAYERS: Record<Style, readonly string[]> = { waves: [body, waves, front], headband: [body, short, band, front] }

/** One cell in points, with a little floor below for the shadow. The soles are at SOLES. */
export const FRAME = { w: 64, h: 66 } as const
const CELL = 64, SOLES = 63
const ROW: Record<Facing, number> = { down: 0, up: 1, left: 2, right: 2 }
/** Points a second, and how far one drawn step carries the player, so the feet don't slide. */
const PACE = 115
const STRIDE = 11.5

/** The sheet in someone's own colors, as sharp as this screen can show it. */
async function sheetOf(look: Look, style: Style, dense: number): Promise<HTMLCanvasElement> {
  const layers = await Promise.all(LAYERS[style].map(picture)), { canvas, pen } = canvasOf(layers[0].width, layers[0].height)
  for (const layer of layers) pen.drawImage(layer, 0, 0)
  const data = pen.getImageData(0, 0, canvas.width, canvas.height), px = new Uint32Array(data.data.buffer), roles = rolePixels(), paint = paintFor(look)
  for (let i = 0; i < px.length; i++) { const role = roles.get(px[i]); if (role !== undefined) px[i] = paint[role] }
  pen.putImageData(data, 0, 0)
  return sharp(canvas, dense)
}

export interface Place { at: Point; facing: Facing }

export function createWalker(canvas: HTMLCanvasElement, look: Look, style: Style, start: Place, calm: () => boolean, moved: (place: Place) => void) {
  const pen = canvas.getContext('2d')!, dense = density()
  canvas.width = Math.round(FRAME.w * dense); canvas.height = Math.round(FRAME.h * dense)
  let { at, facing } = start
  let path: Point[] = [], held: Facing | null = null, arrive: (() => void) | null = null
  let sheet: HTMLCanvasElement | null = null, tick = 0, last = 0, walked = 0, shown = '', gone = false

  function draw(frame: number) {
    canvas.style.transform = `translate(${Math.round(at.x - FRAME.w / 2)}px, ${Math.round(at.y - SOLES)}px)${facing === 'left' ? ' scaleX(-1)' : ''}`
    canvas.style.zIndex = String(Math.round(at.y))
    const now = `${facing} ${frame}`
    if (!sheet || now === shown) return
    shown = now
    const size = CELL * dense
    pen.clearRect(0, 0, canvas.width, canvas.height)
    pen.fillStyle = 'rgb(0 0 0 / 0.35)'
    pen.beginPath()
    pen.ellipse(size / 2, (SOLES - 1) * dense, 19 * dense, 4 * dense, 0, 0, Math.PI * 2)
    pen.fill()
    pen.drawImage(sheet, frame * size, ROW[facing] * size, size, size, 0, 0, size, size)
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
    last = now
    let left = (PACE * ms) / 1000
    walked += left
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
    draw((1 + Math.floor(walked / STRIDE)) % 4)
    tick = requestAnimationFrame(step)
  }
  function go() { if (!tick) { last = performance.now(); tick = requestAnimationFrame(step) } }

  void sheetOf(look, style, dense).then((s) => { if (!gone) { sheet = s; draw(0) } }, () => { /* no picture: everything still works by tapping */ })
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
