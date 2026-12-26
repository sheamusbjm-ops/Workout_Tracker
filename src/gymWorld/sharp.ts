import type { Look } from '../db/types'
import { paintFor, pixel, rolePixels } from '../logic/playerSheet'

// Gym world art has two pixels for each of the screen's points. An iPhone has three, and stretching two pixels over
// three makes some of them twice as thick as others. So: enlarge by whole steps, then average down to the real size.

type Art = HTMLImageElement | HTMLCanvasElement

export function canvasOf(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  return { canvas, pen: canvas.getContext('2d')! }
}

/** How many real pixels one point has here. */
export const density = () => Math.min(4, Math.max(1, window.devicePixelRatio || 1))

/** The art at `scale` times half its drawn size in points, with exactly as many pixels as this screen shows. */
export function sharp(art: Art, dense = density(), scale = 1): HTMLCanvasElement {
  const grow = (dense * scale) / 2, to = canvasOf(Math.round(art.width * grow), Math.round(art.height * grow))
  if (Number.isInteger(grow)) {
    to.pen.imageSmoothingEnabled = false
    to.pen.drawImage(art, 0, 0, to.canvas.width, to.canvas.height)
    return to.canvas
  }
  const times = Number.isInteger(grow * 2) ? grow * 2 : Math.ceil(grow) + 1, big = canvasOf(art.width * times, art.height * times)
  big.pen.imageSmoothingEnabled = false
  big.pen.drawImage(art, 0, 0, big.canvas.width, big.canvas.height)
  to.pen.imageSmoothingQuality = 'high'
  to.pen.drawImage(big.canvas, 0, 0, to.canvas.width, to.canvas.height)
  // Give its memory back at once: phones allow only so much.
  big.canvas.width = big.canvas.height = 0
  return to.canvas
}

const loaded = new Map<string, Promise<HTMLImageElement>>()
export function picture(src: string): Promise<HTMLImageElement> {
  let p = loaded.get(src)
  if (!p) {
    p = (async () => { const i = new Image(); i.src = src; await i.decode(); return i })()
    p.catch(() => loaded.delete(src))
    loaded.set(src, p)
  }
  return p
}

type Paint = ReadonlyMap<number, number>
function repaint(canvas: HTMLCanvasElement, paint: Paint): HTMLCanvasElement {
  const pen = canvas.getContext('2d')!, data = pen.getImageData(0, 0, canvas.width, canvas.height), px = new Uint32Array(data.data.buffer)
  for (let i = 0; i < px.length; i++) { const to = paint.get(px[i]); if (to !== undefined) px[i] = to }
  pen.putImageData(data, 0, 0)
  return canvas
}

/** Repaints the player's key colors with someone's own. */
export function inColors(canvas: HTMLCanvasElement, look: Look): HTMLCanvasElement {
  const paint = paintFor(look)
  return repaint(canvas, new Map([...rolePixels()].map(([from, role]) => [from, paint[role]])))
}

/** A machine's frame, light to dark, at each level: bare steel, red as it was drawn, gold. */
const DRAWN = ['ff8a50', 'f04438', 'dc1238', '931029', '92182b', '53152a', '4a1425']
const METAL: Record<number, readonly string[]> = {
  1: ['d3ccca', 'b3abae', '948c94', '625c68', '625c68', '3d3843', '37323d'],
  3: ['ffe9a0', 'f7cd52', 'e3ab2c', 'a4701c', 'a4701c', '5e3b16', '523213'],
}
const METAL_PAINT = new Map(Object.entries(METAL).map(([level, to]) => [Number(level), new Map(DRAWN.map((from, i) => [pixel(from), pixel(to[i])])) as Paint]))
/** The machine at that level, drawn on a canvas of its own. */
export function inMetal(art: Art, level: number): Art {
  const paint = METAL_PAINT.get(level)
  if (!paint) return art
  const { canvas, pen } = canvasOf(art.width, art.height)
  pen.drawImage(art, 0, 0)
  return repaint(canvas, paint)
}
