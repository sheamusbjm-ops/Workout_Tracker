// ChatGPT's Gym world 02: the player using a machine. Each lift is one sheet of eight frames, machine included.
import type { Look } from '../db/types'
import type { StationId } from '../logic/stations'
import benchBase from './art/bench-base.png'
import rackMinusPair from './art/dumbbell-rack-minus-pair.png'
import benchBand from './art/lift/bench-band.png'
import benchBar from './art/lift/bench-bar.png'
import benchBody from './art/lift/bench-body.png'
import benchFront from './art/lift/bench-front.png'
import benchWaves from './art/lift/bench-messy-hair.png'
import benchShort from './art/lift/bench-short-hair.png'
import curlBand from './art/lift/curl-band.png'
import curlBody from './art/lift/curl-body.png'
import curlFront from './art/lift/curl-front.png'
import curlWaves from './art/lift/curl-messy-hair.png'
import curlShort from './art/lift/curl-short-hair.png'
import pullBand from './art/lift/pull-up-band.png'
import pullBody from './art/lift/pull-up-body.png'
import pullFront from './art/lift/pull-up-front.png'
import pullWaves from './art/lift/pull-up-messy-hair.png'
import pullShort from './art/lift/pull-up-short-hair.png'
import squatBand from './art/lift/squat-band.png'
import squatBar from './art/lift/squat-bar.png'
import squatBody from './art/lift/squat-body.png'
import squatFront from './art/lift/squat-front.png'
import squatWaves from './art/lift/squat-messy-hair.png'
import squatShort from './art/lift/squat-short-hair.png'
import pullUpBar from './art/pull-up-bar.png'
import squatBase from './art/squat-base.png'
import { canvasOf, inColors, inMetal, picture, sharp } from './sharp'
import type { Style } from './walker'

/** One cell in points. Its bottom middle is the machine's place on the floor. */
export const LIFT = { w: 144, h: 136, columns: 4, frames: 8, ms: 120, reps: 4 } as const

type Hair = Record<Style, readonly string[]>
/** From back to front: the machine without what moves, then the layers above it. */
const LIFTS: Record<StationId, { machine: string; behind: readonly string[]; hair: Hair; before: readonly string[] }> = {
  'bench-press': { machine: benchBase, behind: [benchBody], hair: { waves: [benchWaves], headband: [benchShort, benchBand] }, before: [benchBar, benchFront] },
  'squat-rack': { machine: squatBase, behind: [squatBar, squatBody], hair: { waves: [squatWaves], headband: [squatShort, squatBand] }, before: [squatFront] },
  'pull-up-bar': { machine: pullUpBar, behind: [pullBody], hair: { waves: [pullWaves], headband: [pullShort, pullBand] }, before: [pullFront] },
  dumbbells: { machine: rackMinusPair, behind: [curlBody], hair: { waves: [curlWaves], headband: [curlShort, curlBand] }, before: [curlFront] },
}

const BARS: readonly string[] = [benchBar, squatBar]

export async function liftSheet(id: StationId, look: Look, style: Style, dense: number, level: number): Promise<HTMLCanvasElement> {
  const lift = LIFTS[id]
  const drawn = [...lift.behind, ...lift.hair[style], ...lift.before]
  const [base, ...pictures] = await Promise.all([lift.machine, ...drawn].map(picture))
  // The bar belongs to the machine, so it changes with it.
  const machine = inMetal(base, level), layers = pictures.map((p, i) => (BARS.includes(drawn[i]) ? inMetal(p, level) : p))
  const { canvas, pen } = canvasOf(layers[0].width, layers[0].height), w = LIFT.w * 2, h = LIFT.h * 2
  for (let f = 0; f < LIFT.frames; f++) pen.drawImage(machine, (f % LIFT.columns) * w, Math.floor(f / LIFT.columns) * h + h - machine.height)
  for (const layer of layers) pen.drawImage(layer, 0, 0)
  return sharp(inColors(canvas, look), dense)
}
