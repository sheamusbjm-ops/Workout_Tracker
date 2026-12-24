// Loads the player's sheets and gives them a person's colors.
import checkIn from '../assets/player/check-in.png'
import eat from '../assets/player/eat.png'
import idle from '../assets/player/idle.png'
import train from '../assets/player/train.png'
import type { Look } from '../db/types'
import { CELL, paintFor, paintKey, rolePixels, type Act } from '../logic/playerSheet'

const FILES: Record<Act, string> = { train, eat, 'check-in': checkIn, idle }

interface Sheet { canvas: HTMLCanvasElement; pen: CanvasRenderingContext2D; data: ImageData; at: Uint32Array; role: Uint8Array; painted: string }
const loaded = new Map<Act, Promise<Sheet>>()

async function load(act: Act): Promise<Sheet> {
  const img = new Image()
  img.src = FILES[act]
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = img.width; canvas.height = img.height
  const pen = canvas.getContext('2d', { willReadFrequently: true })!
  pen.drawImage(img, 0, 0)
  const data = pen.getImageData(0, 0, img.width, img.height)
  const roles = rolePixels(), at: number[] = [], role: number[] = []
  new Uint32Array(data.data.buffer).forEach((v, i) => { const r = roles.get(v); if (r !== undefined) { at.push(i); role.push(r) } })
  return { canvas, pen, data, at: Uint32Array.from(at), role: Uint8Array.from(role), painted: '' }
}

export function sheetFor(act: Act): Promise<Sheet> {
  let sheet = loaded.get(act)
  if (!sheet) {
    sheet = load(act)
    loaded.set(act, sheet)
    sheet.catch(() => loaded.delete(act)) // try again next time
  }
  return sheet
}

/** Draw one frame, filling the pen's canvas with the cell or with the part of it given by `crop`. */
export function drawFrame(pen: CanvasRenderingContext2D, sheet: Sheet, look: Look, frame: number, crop: { x: number; y: number; size: number } | null) {
  if (sheet.painted !== paintKey(look)) {
    const paint = paintFor(look), px = new Uint32Array(sheet.data.data.buffer)
    sheet.at.forEach((p, i) => { px[p] = paint[sheet.role[i]] })
    sheet.pen.putImageData(sheet.data, 0, 0)
    sheet.painted = paintKey(look)
  }
  const x = (frame % CELL.columns) * CELL.w + (crop?.x ?? 0), y = Math.floor(frame / CELL.columns) * CELL.h + (crop?.y ?? 0)
  const w = crop?.size ?? CELL.w, h = crop?.size ?? CELL.h
  pen.clearRect(0, 0, w, h)
  pen.drawImage(sheet.canvas, x, y, w, h, 0, 0, w, h)
}
