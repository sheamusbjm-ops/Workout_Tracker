import type { Look } from '../../db/types'
import { paintFor, rolePixels } from '../../logic/playerSheet'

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

/** The art at half its drawn size in points, with exactly as many pixels as this screen shows. */
export function sharp(art: Art, dense = density()): HTMLCanvasElement {
  const to = canvasOf(Math.round((art.width / 2) * dense), Math.round((art.height / 2) * dense))
  if (dense === 2) { to.pen.drawImage(art, 0, 0); return to.canvas }
  const times = Math.ceil(dense), big = canvasOf(art.width * times, art.height * times)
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

/** Repaints the player's key colors with someone's own. */
export function inColors(canvas: HTMLCanvasElement, look: Look): HTMLCanvasElement {
  const pen = canvas.getContext('2d')!, data = pen.getImageData(0, 0, canvas.width, canvas.height)
  const px = new Uint32Array(data.data.buffer), roles = rolePixels(), paint = paintFor(look)
  for (let i = 0; i < px.length; i++) { const role = roles.get(px[i]); if (role !== undefined) px[i] = paint[role] }
  pen.putImageData(data, 0, 0)
  return canvas
}
