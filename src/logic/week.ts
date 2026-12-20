/** Monday 00:00 local time of the week containing `now`. */
export function startOfWeek(now: number): number {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  const offset = (d.getDay() + 6) % 7 // Monday = 0
  d.setDate(d.getDate() - offset)
  return d.getTime()
}

/** Which days of the current week (Mon..Sun) had a workout start. */
export function trainedDays(startedAts: number[], now: number): boolean[] {
  const days = Array<boolean>(7).fill(false)
  const start = new Date(startOfWeek(now))
  for (const t of startedAts) {
    for (let i = 0; i < 7; i++) {
      const a = new Date(start); a.setDate(start.getDate() + i)
      const b = new Date(start); b.setDate(start.getDate() + i + 1)
      if (t >= a.getTime() && t < b.getTime()) days[i] = true
    }
  }
  return days
}

/** Monday-first index of today. */
export function todayIndex(now: number): number {
  return (new Date(now).getDay() + 6) % 7
}

export function daysAgoLabel(then: number, now: number): string {
  const a = new Date(then); a.setHours(0, 0, 0, 0)
  const b = new Date(now); b.setHours(0, 0, 0, 0)
  const n = Math.round((b.getTime() - a.getTime()) / 86_400_000)
  if (n <= 0) return 'today'
  if (n === 1) return 'yesterday'
  return `${n} days ago`
}

/** Weeks in a row (Monday-based) with at least one workout, counting back from this week.
 *  An empty current week doesn't break the streak until it's over. */
export function weekStreak(startedAts: readonly number[], now: number): number {
  const weeks = new Set(startedAts.map((t) => startOfWeek(t)))
  let wk = startOfWeek(now)
  const prev = (t: number) => { const d = new Date(t); d.setDate(d.getDate() - 7); return startOfWeek(d.getTime() + 12 * 3600_000) }
  if (!weeks.has(wk)) wk = prev(wk)
  let n = 0
  while (weeks.has(wk)) { n++; wk = prev(wk) }
  return n
}
