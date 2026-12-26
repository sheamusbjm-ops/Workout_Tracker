// Loads the player's sheets and gives them a person's colors.
import idle from '../assets/player/idle.png'
import type { Look } from '../db/types'
import { CELL, paintFor, paintKey, refine, rolePixels, sameAsBefore, wholePixels } from '../logic/playerSheet'

interface Sheet { canvas: HTMLCanvasElement; pen: CanvasRenderingContext2D; data: ImageData; at: Uint32Array; role: Uint8Array; painted: string; still: readonly boolean[] }
let loaded: Promise<Sheet> | null = null

async function load(): Promise<Sheet> {
  const img = new Image()
  img.src = idle
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = img.width; canvas.height = img.height
  const pen = canvas.getContext('2d', { willReadFrequently: true })!
  pen.drawImage(img, 0, 0)
  const data = pen.getImageData(0, 0, img.width, img.height)
  const pixels = new Uint32Array(data.data.buffer), roles = rolePixels(), at: number[] = [], role: number[] = []
  const still = sameAsBefore(pixels)
  pixels.forEach((v, i) => { const r = roles.get(v); if (r !== undefined) { at.push(i); role.push(r) } })
  return { canvas, pen, data, at: Uint32Array.from(at), role: Uint8Array.from(role), painted: '', still }
}

/** The player glancing at their watch. */
export function idleSheet(): Promise<Sheet> {
  if (!loaded) {
    loaded = load()
    loaded.catch(() => { loaded = null }) // try again next time
  }
  return loaded
}

const fine = document.createElement('canvas')

/** Draw one frame standing on the bottom edge of the pen's canvas, or all of the part given by `crop` in its middle. */
export function drawFrame(pen: CanvasRenderingContext2D, sheet: Sheet, look: Look, frame: number, crop: { x: number; y: number; size: number } | null) {
  if (sheet.painted !== paintKey(look)) {
    const paint = paintFor(look), px = new Uint32Array(sheet.data.data.buffer)
    sheet.at.forEach((p, i) => { px[p] = paint[sheet.role[i]] })
    sheet.pen.putImageData(sheet.data, 0, 0)
    sheet.painted = paintKey(look)
  }
  const x = (frame % CELL.columns) * CELL.w + (crop?.x ?? 0), y = Math.floor(frame / CELL.columns) * CELL.h + (crop?.y ?? 0)
  const w = crop?.size ?? CELL.w, h = crop?.size ?? CELL.h
  const px = refine(new Uint32Array(sheet.pen.getImageData(x, y, w, h).data.buffer), w, h)
  if (fine.width !== w * 2 || fine.height !== h * 2) { fine.width = w * 2; fine.height = h * 2 }
  fine.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px.buffer as ArrayBuffer), w * 2, h * 2), 0, 0)
  const { width, height } = pen.canvas, k = wholePixels(width, w * 2, !!crop)
  pen.clearRect(0, 0, width, height)
  pen.imageSmoothingEnabled = false
  pen.drawImage(fine, Math.round((width - w * 2 * k) / 2), crop ? Math.round((height - h * 2 * k) / 2) : height - h * 2 * k, w * 2 * k, h * 2 * k)
}
