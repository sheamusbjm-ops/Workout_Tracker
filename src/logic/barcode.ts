// Product barcodes: EAN-13, EAN-8, UPC-A and UPC-E. The same product is always stored under one number.

/** Last digit of a retail barcode, worked out from the ones before it. */
function checkDigit(body: string): number {
  let sum = 0
  for (let i = 0; i < body.length; i++) sum += Number(body[body.length - 1 - i]) * (i % 2 === 0 ? 3 : 1)
  return (10 - (sum % 10)) % 10
}

export const validCheckDigit = (code: string) => /^\d{8,14}$/.test(code) && checkDigit(code.slice(0, -1)) === Number(code.at(-1))

/** The short code on small US packages, written out as the full 12 digits. */
export function expandUpcE(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null
  const [n, a, b, c, d, e, last, check] = code
  const body = last <= '2' ? `${n}${a}${b}${last}0000${c}${d}${e}`
    : last === '3' ? `${n}${a}${b}${c}00000${d}${e}`
      : last === '4' ? `${n}${a}${b}${c}${d}00000${e}`
        : `${n}${a}${b}${c}${d}${e}0000${last}`
  return checkDigit(body) === Number(check) ? body + check : null
}

/** 12-digit US codes become 13 digits with a leading 0, the way Open Food Facts stores them. */
export function normalizeBarcode(code: string): string {
  const digits = code.trim().replace(/^0+(?=\d{8})/, '')
  return digits.length > 8 && digits.length < 13 ? digits.padStart(13, '0') : digits
}

/** What the camera read, as one checked number. null = misread or not a product code. */
export function readBarcodeText(text: string, format: string): string | null {
  const code = text.replace(/\D/g, '')
  const full = format === 'UPCE' && code.length === 8 ? expandUpcE(code) : code
  return full && validCheckDigit(full) ? normalizeBarcode(full) : null
}
