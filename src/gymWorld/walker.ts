// Draws and moves the walking player. React only hears about arrivals.
import type { Look } from '../db/types'
import type { StationId } from '../logic/stations'
import band from './art/walk-band.png'
import front from './art/walk-front.png'
import body from './art/walk-jacked-body.png'
import waves from './art/walk-messy-hair.png'
import short from './art/walk-short-hair.png'
import { LIFT, liftSheet } from './lifts'
import { canvasOf, density, inColors, picture, sharp } from './sharp'
import { facingTo, findPath, spot, stepFrom, type Facing, type Point } from './world'

/** ChatGPT's Gym world 01, the approved Player 03. Only these two are drawn so far, so every hairstyle gets the closer one. */
export type Style = 'waves' | 'headband'
export const styleOf = (look: Look): Style => (['messy', 'curly', 'afro', 'long'].includes(look.hair) ? 'waves' : 'headband')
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
  return sharp(inColors(canvas, look), dense)
}

export interface Place { at: Point; facing: Facing }

interface Walker {
  /** The walking player, and the one using a machine. Only one of the two shows. */
  canvas: HTMLCanvasElement; stage: HTMLCanvasElement
  look: Look; levelOf: (id: StationId) => number; start: Place; calm: () => boolean
  moved: (place: Place) => void
  /** Which machine is part of the lifting picture right now, so its own picture has to hide. */
  lifting: (id: StationId | null) => void
}

export function createWalker({ canvas, stage, look, levelOf, start, calm, moved, lifting }: Walker) {
  const pen = canvas.getContext('2d')!, dense = density()
  canvas.width = Math.round(FRAME.w * dense); canvas.height = Math.round(FRAME.h * dense)
  const style = styleOf(look)
  let { at, facing } = start
  let path: Point[] = [], held: Facing | null = null, arrive: (() => void) | null = null
  let sheet: HTMLCanvasElement | null = null, tick = 0, last = 0, walked = 0, shown = '', gone = false
  const lifts = new Map<string, Promise<HTMLCanvasElement>>()
  let set = 0, reps = 0
  const sheetFor = (id: StationId) => {
    const level = levelOf(id), key = `${id} ${level}`
    let sheet = lifts.get(key)
    if (!sheet) {
      sheet = liftSheet(id, look, style, dense, level)
      lifts.set(key, sheet)
      sheet.catch(() => lifts.delete(key)) // try again next time
    }
    return sheet
  }

  function putDown() {
    set++ // whatever is still loading is for nobody now
    cancelAnimationFrame(reps)
    if (stage.hidden) return
    stage.hidden = true; canvas.hidden = false
    lifting(null)
  }
  function pickUp(id: StationId, lift: HTMLCanvasElement) {
    const at = spot(id), show = stage.getContext('2d')!, w = Math.round(LIFT.w * dense), h = Math.round(LIFT.h * dense)
    let on = -1, begun = 0
    const frame = (n: number) => {
      if (n === on) return
      on = n
      show.clearRect(0, 0, w, h)
      show.drawImage(lift, (n % LIFT.columns) * w, Math.floor(n / LIFT.columns) * h, w, h, 0, 0, w, h)
    }
    stage.width = w; stage.height = h
    stage.style.transform = `translate(${at.x - LIFT.w / 2}px, ${at.y - LIFT.h}px)`
    stage.style.zIndex = String(at.y + 1)
    frame(0)
    stage.hidden = false; canvas.hidden = true
    lifting(id)
    // People who prefer no motion see the start of the lift until they walk on.
    if (calm()) return
    const go = (now: number) => {
      begun ||= now
      const n = Math.floor((now - begun) / LIFT.ms)
      if (n >= LIFT.frames * LIFT.reps) { putDown(); return }
      frame(n % LIFT.frames)
      reps = requestAnimationFrame(go)
    }
    reps = requestAnimationFrame(go)
  }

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
      putDown()
      held = null
      path = findPath(at, to)
      arrive = () => { if (turn) { facing = turn; draw(0); moved({ at, facing }) } done?.() }
      if (calm()) { at = path.at(-1) ?? at; path = []; cancelAnimationFrame(tick); rest() } else go()
    },
    /** Arrow keys: walk that way until let go. */
    hold(way: Facing | null, done?: () => void) {
      held = way
      if (!way) return
      putDown()
      path = path.slice(0, 1)
      arrive = done ?? null
      if (calm()) { facing = way; at = stepFrom(at, way) ?? at; held = null; path = []; rest() } else go()
    },
    /** Get the lift's pictures ready while walking there. */
    prepare(id: StationId) { void sheetFor(id).catch(() => {}) },
    /** One short set, then stand again. */
    lift(id: StationId) {
      const mine = ++set
      sheetFor(id).then((sheet) => { if (mine === set && !gone) pickUp(id, sheet) }, () => { /* no picture: just stand there */ })
    },
    stop() { gone = true; cancelAnimationFrame(tick); putDown() },
  }
}
