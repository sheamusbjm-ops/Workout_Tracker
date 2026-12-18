// Builds an .ics file for a recurring gym reminder (iOS web push is unreliable, calendars are not).

export const WEEKDAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const
export type Weekday = (typeof WEEKDAYS)[number]

export interface ReminderOptions {
  days: Weekday[]
  /** "HH:MM", local time */
  time: string
  durationMinutes: number
  appUrl: string
  /** first occurrence on or after this date */
  from: Date
  uid: string
  now: Date
  title?: string
}

function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** Fold lines longer than 75 octets (RFC 5545 §3.1). */
export function foldLine(line: string): string {
  const bytes = new TextEncoder().encode(line)
  if (bytes.length <= 75) return line
  const out: string[] = []
  let cur = ''
  let curLen = 0
  for (const ch of line) {
    const len = new TextEncoder().encode(ch).length
    const limit = out.length === 0 ? 75 : 74
    if (curLen + len > limit) { out.push(cur); cur = ''; curLen = 0 }
    cur += ch; curLen += len
  }
  out.push(cur)
  return out.join('\r\n ')
}

const pad = (n: number) => String(n).padStart(2, '0')
/** Floating local date-time (no Z): calendars show it at that wall-clock time wherever you are. */
function localStamp(d: Date): string {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`
}
function utcStamp(d: Date): string {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
}

/** First date on/after `from` that falls on one of `days`, at `time`. */
export function firstOccurrence(from: Date, days: readonly Weekday[], time: string): Date {
  const [h, m] = time.split(':').map(Number)
  for (let i = 0; i < 7; i++) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, h, m)
    if (days.includes(WEEKDAYS[(d.getDay() + 6) % 7])) return d
  }
  throw new Error('Pick at least one day')
}

export function buildReminderIcs(o: ReminderOptions): string {
  if (o.days.length === 0) throw new Error('Pick at least one day')
  if (!/^\d{1,2}:\d{2}$/.test(o.time)) throw new Error('Invalid time')
  const start = firstOccurrence(o.from, o.days, o.time)
  const end = new Date(start.getTime() + o.durationMinutes * 60000)
  const ordered = WEEKDAYS.filter((d) => o.days.includes(d))
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Workout Tracker//Gym reminder//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${o.uid}`,
    `DTSTAMP:${utcStamp(o.now)}`,
    `DTSTART:${localStamp(start)}`,
    `DTEND:${localStamp(end)}`,
    `RRULE:FREQ=WEEKLY;BYDAY=${ordered.join(',')}`,
    `SUMMARY:${escapeText(o.title ?? 'Gym 🏋️')}`,
    `DESCRIPTION:${escapeText(`Open your workout log: ${o.appUrl}`)}`,
    `URL:${o.appUrl}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(o.title ?? 'Gym time')}`, 'TRIGGER:-PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ]
  return lines.map(foldLine).join('\r\n') + '\r\n'
}
