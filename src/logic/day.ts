// Calendar days as local YYYY-MM-DD strings, so a food log never shifts with time zones or clock changes.

export function dayKey(ts: number): string {
  const d = new Date(ts)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Local noon of the day: safe to format or do day maths on. */
export function dayToDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

export function addDays(day: string, n: number): string {
  const d = dayToDate(day)
  d.setDate(d.getDate() + n)
  return dayKey(d.getTime())
}

/** Every day from `from` to `to`, both included. */
export function dayRange(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}

export function dayLabel(day: string, today: string): string {
  if (day === today) return 'Today'
  if (day === addDays(today, -1)) return 'Yesterday'
  if (day === addDays(today, 1)) return 'Tomorrow'
  return dayToDate(day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

/** An earlier meal, named by its day: "yesterday’s dinner", "Monday’s dinner", "dinner from Dec 12". */
export function mealFrom(meal: string, day: string, today: string): string {
  if (day === addDays(today, -1)) return `yesterday’s ${meal}`
  if (day > addDays(today, -7) && day < today) return `${dayToDate(day).toLocaleDateString(undefined, { weekday: 'long' })}’s ${meal}`
  return `${meal} from ${dayToDate(day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
}
