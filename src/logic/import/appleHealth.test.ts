import { describe, expect, it } from 'vitest'
import { AppleHealthReader, coveredMinutes, parseAppleDate, readAppleHealth } from './appleHealth'
import { listZip } from './zip'

/** Dates in the test's own time zone, so days come out the same everywhere. */
const at = (y: number, m: number, d: number, h: number, min = 0) => {
  const t = new Date(y, m - 1, d, h, min), p = (n: number) => String(Math.abs(n)).padStart(2, '0'), o = -t.getTimezoneOffset()
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())} ${p(t.getHours())}:${p(t.getMinutes())}:00 ${o < 0 ? '-' : '+'}${p(Math.trunc(o / 60))}${p(o % 60)}`
}
const rec = (type: string, value: string, from: string, to = from, o = '') => ` <Record type="${type}" sourceName="Phone" ${o}creationDate="${from}" startDate="${from}" endDate="${to}" value="${value}"/>\n`
const Q = 'HKQuantityTypeIdentifier', S = 'HKCategoryTypeIdentifierSleepAnalysis', V = 'HKCategoryValueSleepAnalysis'
const HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE HealthData [\n<!ELEMENT Record ((MetadataEntry|HeartRateVariabilityMetadataList)*)>\n]>\n<HealthData locale="en_US">\n'
const steps = (source: string, value: number, h: number) =>
  ` <Record type="${Q}StepCount" sourceName="${source}" device="&lt;&lt;HKDevice: 0x1&gt;, name:a > b&gt;" unit="count" startDate="${at(2026, 12, 20, h)}" endDate="${at(2026, 12, 20, h, 10)}" value="${value}"/>\n`

const XML = HEAD
  + rec(`${Q}BodyMass`, '180.4', at(2026, 12, 20, 7), undefined, 'unit="lb" ') + rec(`${Q}BodyMass`, '181.2', at(2026, 12, 20, 21), undefined, 'unit="lb" ')
  + rec(`${Q}BodyFatPercentage`, '0.183', at(2026, 12, 20, 7), undefined, 'unit="%" ')
  + rec(`${Q}BodyMass`, '9000', at(2026, 12, 19, 7), undefined, 'unit="lb" ')
  + steps('Watch', 1000, 9) + steps('Phone', 800, 9) + steps('Phone', 500, 15)
  + rec(`${Q}RestingHeartRate`, '58', at(2026, 12, 20, 12)) + rec(`${Q}RestingHeartRate`, '61', at(2026, 12, 20, 20))
  + rec(S, `${V}InBed`, at(2026, 12, 19, 22), at(2026, 12, 20, 8))
  + rec(S, `${V}AsleepCore`, at(2026, 12, 19, 23), at(2026, 12, 20, 2)) + rec(S, `${V}Awake`, at(2026, 12, 20, 2), at(2026, 12, 20, 3))
  + rec(S, `${V}AsleepREM`, at(2026, 12, 20, 3), at(2026, 12, 20, 6)) + rec(S, `${V}Asleep`, at(2026, 12, 20, 1), at(2026, 12, 20, 2))
  + rec(`${Q}HeartRate`, '150', at(2026, 12, 20, 12))
  + ' <ClinicalRecord type="AllergyIntolerance" identifier="x" sourceName="Hospital" resourceFilePath="/clinical-records/a.json"/>\n</HealthData>'
const EXPECTED = {
  days: [{ day: '2026-12-20', steps: 1500, sleep_min: 360, resting_hr: 60 }],
  weights: [{ day: '2026-12-20', weight: 181.2, unit: 'lb', fat_percent: 18.3 }],
}

const deflate = async (text: string) =>
  new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())

/** [offset, bytes, value] fields in an otherwise empty header */
function header(size: number, fields: [number, 2 | 4, number][]) {
  const v = new DataView(new ArrayBuffer(size))
  for (const [at, bytes, value] of fields) if (bytes === 2) v.setUint16(at, value, true); else v.setUint32(at, value, true)
  return v.buffer
}

async function zip(files: [string, string][]): Promise<Blob> {
  const parts: BlobPart[] = [], central: BlobPart[] = []
  let offset = 0
  for (const [name, text] of files) {
    const data = await deflate(text), n = new TextEncoder().encode(name), size = new Blob([text]).size
    // the local header leaves sizes at 0, as writers that stream do
    parts.push(header(30, [[0, 4, 0x04034b50], [8, 2, 8], [26, 2, n.length]]), n, data)
    central.push(header(46, [[0, 4, 0x02014b50], [10, 2, 8], [20, 4, data.length], [24, 4, size], [28, 2, n.length], [42, 4, offset]]), n)
    offset += 30 + n.length + data.length
  }
  const dir = new Blob(central)
  return new Blob([...parts, dir, header(22, [[0, 4, 0x06054b50], [8, 2, files.length], [10, 2, files.length], [12, 4, dir.size], [16, 4, offset]])])
}

describe('Apple Health export', () => {
  it('reads dates with their time zone', () => {
    expect(parseAppleDate('2026-12-20 23:14:05 -0500')).toBe(Date.UTC(2026, 11, 21, 4, 14, 5))
    expect(parseAppleDate('2026-06-20 05:30:00 +0530')).toBe(Date.UTC(2026, 5, 20))
    expect(parseAppleDate('yesterday')).toBeNull()
  })
  it('counts overlapping sleep once', () => {
    const m = 60_000
    expect(coveredMinutes([[0, 60 * m], [30 * m, 90 * m], [40 * m, 50 * m], [120 * m, 130 * m]])).toBe(100)
  })
  it('reads the same numbers however the file is cut up', () => {
    for (const size of [1, 7, 64, 1000, XML.length]) {
      const r = new AppleHealthReader()
      for (let i = 0; i < XML.length; i += size) r.push(XML.slice(i, i + size))
      expect(r.finish(), `chunks of ${size}`).toEqual(EXPECTED)
    }
  })
  it('finds the main file in the zip, whatever language it is named in', async () => {
    const cda = `<ClinicalDocument>${'x'.repeat(XML.length * 2)}</ClinicalDocument>`
    const file = await zip([['apple_health_export/export_cda.xml', cda], ['apple_health_export/exportación.xml', XML], ['apple_health_export/clinical-records/a.json', '{}']])
    expect((await listZip(file)).map((e) => e.name)).toContain('apple_health_export/exportación.xml')
    expect(await readAppleHealth(file)).toEqual(EXPECTED)
    expect(await readAppleHealth(new Blob([XML]))).toEqual(EXPECTED)
  })
  it('explains files it cannot use', async () => {
    await expect(readAppleHealth(new Blob(['hello']))).rejects.toThrow(/doesn’t look like/)
    await expect(readAppleHealth(await zip([['a.txt', 'x']]))).rejects.toThrow(/doesn’t look like/)
    const whole = await zip([['export.xml', XML]])
    await expect(readAppleHealth(whole.slice(0, whole.size - 40))).rejects.toThrow(/damaged/)
  })
})
