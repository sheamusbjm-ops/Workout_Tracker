/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { expect, it } from 'vitest'
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
import { expandUpcE, normalizeBarcode, readBarcodeText, validCheckDigit } from './barcode'

it('checks the last digit', () => {
  for (const c of ['3017620422003', '036000291452', '96385074']) expect(validCheckDigit(c)).toBe(true)
  for (const c of ['3017620422004', '036000291453', '123', 'abc']) expect(validCheckDigit(c)).toBe(false)
})
it('writes short US codes out in full', () => {
  expect(expandUpcE('04252614')).toBe('042100005264')
  expect(expandUpcE('04252615')).toBeNull()
})
it('keeps one number per product, however it was read', () => {
  expect(normalizeBarcode('036000291452')).toBe('0036000291452')
  expect(normalizeBarcode('0036000291452')).toBe('0036000291452')
  expect(normalizeBarcode('00036000291452')).toBe('0036000291452')
  expect(normalizeBarcode('3017620422003')).toBe('3017620422003')
  expect(normalizeBarcode('96385074')).toBe('96385074')
  expect(readBarcodeText('036000291452', 'UPCA')).toBe(readBarcodeText('0036000291452', 'EAN13'))
  expect(readBarcodeText('04252614', 'UPCE')).toBe('0042100005264')
  expect(readBarcodeText('3017620422004', 'EAN13')).toBeNull()
})

/** Draw an EAN-13 as plain pixels. */
function draw(code: string) {
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
  const P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'][Number(code[0])]
  const flip = (s: string) => s.replace(/./g, (b) => (b === '1' ? '0' : '1'))
  const left = [...code.slice(1, 7)].map((d, i) => (P[i] === 'L' ? L[Number(d)] : [...flip(L[Number(d)])].reverse().join(''))).join('')
  const right = [...code.slice(7)].map((d) => flip(L[Number(d)])).join('')
  const bits = '0'.repeat(12) + '101' + left + '01010' + right + '101' + '0'.repeat(12)
  const w = bits.length * 3, h = 120, data = new Uint8ClampedArray(w * h * 4).fill(255)
  for (let y = 10; y < h - 10; y++) for (let x = 0; x < w; x++) if (bits[Math.floor(x / 3)] === '1') data.fill(0, (y * w + x) * 4, (y * w + x) * 4 + 3)
  return { data, width: w, height: h, colorSpace: 'srgb' } as ImageData
}
it('the bundled reader reads a barcode', async () => {
  const wasm = readFileSync(createRequire(import.meta.url).resolve('zxing-wasm/reader/zxing_reader.wasm'))
  prepareZXingModule({ overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer } })
  const [r] = await readBarcodes(draw('3017620422003'), { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true })
  expect(readBarcodeText(r.text, r.format)).toBe('3017620422003')
})
