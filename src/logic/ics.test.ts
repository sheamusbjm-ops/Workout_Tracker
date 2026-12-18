import { describe, expect, it } from 'vitest'
import { buildReminderIcs, firstOccurrence, foldLine } from './ics'

const base = {
  time: '17:30', durationMinutes: 75, appUrl: 'https://example.github.io/workout-tracker/',
  from: new Date(2026, 11, 18), uid: 'abc@workout-tracker', now: new Date(Date.UTC(2026, 11, 18, 14, 0)),
}

describe('ics reminder', () => {
  it('finds the first matching weekday', () => {
    // 18 Dec 2026 is a Friday
    expect(firstOccurrence(new Date(2026, 11, 18), ['MO', 'WE'], '17:30')).toEqual(new Date(2026, 11, 21, 17, 30))
    expect(firstOccurrence(new Date(2026, 11, 18), ['FR'], '06:00')).toEqual(new Date(2026, 11, 18, 6, 0))
  })
  it('builds a weekly recurring event with an alarm and the app link', () => {
    const ics = buildReminderIcs({ ...base, days: ['TH', 'MO', 'TU', 'FR'] })
    expect(ics).toContain('DTSTART:20261218T173000\r\n')
    expect(ics).toContain('DTEND:20261218T184500\r\n')
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,TH,FR\r\n')
    expect(ics).toContain('URL:https://example.github.io/workout-tracker/')
    expect(ics).toContain('DTSTAMP:20261218T140000Z')
    expect(ics).toMatch(/BEGIN:VALARM[\s\S]*TRIGGER:-PT0M[\s\S]*END:VALARM/)
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true)
  })
  it('rejects an empty day list', () => {
    expect(() => buildReminderIcs({ ...base, days: [] })).toThrow()
  })
  it('folds long lines with a leading space', () => {
    const folded = foldLine('DESCRIPTION:' + 'x'.repeat(100))
    expect(folded.split('\r\n')[1].startsWith(' ')).toBe(true)
    expect(folded.replace(/\r\n /g, '')).toBe('DESCRIPTION:' + 'x'.repeat(100))
  })
})
