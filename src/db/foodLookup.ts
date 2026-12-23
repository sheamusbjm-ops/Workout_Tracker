// Optional online barcode lookup. Only called from a button press, after the user has agreed to it.
// Barcodes only: Open Food Facts keeps search by name for signed-in users.
import type { FoodItem } from '../logic/commonFoods'
import { OFF_FIELDS, parseOffProduct, rateLimiter } from '../logic/openFoodFacts'

const HOST = 'https://world.openfoodfacts.org'
const allow = rateLimiter(12, 60_000)

export const isBarcode = (text: string) => /^\d{8,14}$/.test(text.trim())

export type LookupResult = { ok: true; food: FoodItem | null } | { ok: false; reason: 'offline' | 'busy' | 'failed' }

export async function lookupBarcode(code: string, fetcher: typeof fetch = fetch, now = Date.now()): Promise<LookupResult> {
  if (!isBarcode(code)) return { ok: true, food: null }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, reason: 'offline' }
  if (!allow(now)) return { ok: false, reason: 'busy' }
  const url = `${HOST}/api/v2/product/${code.trim()}.json?fields=${OFF_FIELDS}`
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), 12_000)
  try {
    const res = await fetcher(url, { signal: stop.signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
    if (res.status === 404) return { ok: true, food: null }
    if (res.status === 429 || res.status === 503) return { ok: false, reason: 'busy' }
    if (!res.ok) return { ok: false, reason: 'failed' }
    const json: unknown = await res.json()
    return { ok: true, food: parseOffProduct((json as { product?: unknown } | null)?.product) }
  } catch {
    return { ok: false, reason: 'failed' }
  } finally {
    clearTimeout(timer)
  }
}
