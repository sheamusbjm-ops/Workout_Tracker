import { isWorkingSet, type StatSet } from './stats'

/** Monday 00:00 local time of the week containing `ts`. */
export function weekStart(ts: number): number {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.getTime()
}

export interface VolumeSet extends StatSet {
  date: number
  primary: string
  secondary: string[]
}

/**
 * Hard sets per muscle per week. A working set counts 1 for its primary muscle and
 * `secondaryWeight` (default 0.5) for each secondary muscle. Warm-ups and zero-rep sets don't count.
 */
export function weeklyVolume(sets: readonly VolumeSet[], secondaryWeight = 0.5): Map<number, Map<string, number>> {
  const weeks = new Map<number, Map<string, number>>()
  for (const s of sets) {
    if (!isWorkingSet(s)) continue
    const wk = weekStart(s.date)
    let m = weeks.get(wk)
    if (!m) weeks.set(wk, (m = new Map()))
    m.set(s.primary, (m.get(s.primary) ?? 0) + 1)
    if (secondaryWeight > 0) {
      for (const sec of s.secondary) {
        if (sec !== s.primary) m.set(sec, (m.get(sec) ?? 0) + secondaryWeight)
      }
    }
  }
  return weeks
}
