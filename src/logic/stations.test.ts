import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { finishNow, lift, SCENARIOS, session } from '../gymWorld/fixtures'
import { EXERCISE_LIBRARY } from '../db/exerciseLibrary'
import { addDays, dayKey } from './day'
import {
  addSession, dailyStreak, daysBetween, dayStatuses, enroll, logRest, progressAt, removeSession, settle, station, STATION_RULES, stationDays, stationOf, STATIONS, undoRest,
  type Session, type StationId, type StationRecord, type TierId,
} from './stations'

const zone = process.env.TZ
beforeAll(() => { process.env.TZ = 'America/New_York' })
afterAll(() => { process.env.TZ = zone })

const t = (day: string, time = '18:00') => new Date(`${day}T${time}:00`).getTime()
const START = '2026-01-05'
const chest = (day: string, time?: string) => session(`${day}${time ?? ''}`, t(day, time), 'chest')
/** Enrolled on START, with chest workouts on these days. */
const trained = (days: readonly string[], today: string) =>
  settle({ ...enroll(t(START, '00:00')), sessions: days.map((d) => chest(d)) }, t(today, '20:00'))
const at = (r: StationRecord, id: StationId, today: string) => progressAt(r, station(id)!, today)
const medals = (r: StationRecord, id: StationId) => r.awards.filter((a) => a.kind === 'medal' && a.station === id).map((a) => a.tier)
const streak = (r: StationRecord, today: string) => dailyStreak(dayStatuses(r), today)

describe('which station an exercise belongs to', () => {
  it('puts every muscle but the abs at exactly one station', () => {
    const homeless = new Set(EXERCISE_LIBRARY.map((e) => e.primary_muscle).filter((m) => !stationOf(m)))
    expect([...homeless].sort()).toEqual(['abs', 'obliques'])
    const all = STATIONS.flatMap((s) => s.muscles)
    expect(new Set(all).size).toBe(all.length)
  })
  it('never guesses from a name', () => {
    expect(stationOf('')).toBeNull()
    const mystery = { ...chest(START), lifts: [lift('Bench Press Custom')] }
    const r = addSession(enroll(t(START, '00:00')), mystery, t(START, '20:00'))
    expect(r.awards).toEqual([])
    // It is still a logged day.
    expect(streak(r, START)).toBe(1)
  })
})

describe('medals', () => {
  it('gives Bronze on the first day', () => {
    const r = finishNow(enroll(t(START)), 'chest', t(START), 'a')
    expect(medals(r, 'bench-press')).toEqual(['bronze'])
    expect(at(r, 'bench-press', START)).toMatchObject({ days: 1, firstDay: START, top: { id: 'bronze', earnedOn: START }, next: { id: 'silver', haveDays: 1, haveElapsed: 0, opensOn: '2026-02-04' } })
    expect(medals(r, 'squat-rack')).toEqual([])
  })

  // Every tier after Bronze: exact, one day of training short, one calendar day short.
  for (const tier of STATION_RULES.tiers.slice(1)) {
    const end = addDays(START, tier.elapsed)
    const days = Array.from({ length: tier.days }, (_, i) => addDays(START, i))
    it(`${tier.name}: exactly ${tier.days} days and ${tier.elapsed} calendar days`, () => {
      const r = trained(days, end)
      expect(medals(r, 'bench-press')).toContain(tier.id)
      expect(at(r, 'bench-press', end).top).toMatchObject({ id: tier.id, earnedOn: end })
    })
    it(`${tier.name}: one training day short`, () => expect(medals(trained(days.slice(0, -1), end), 'bench-press')).not.toContain(tier.id))
    it(`${tier.name}: one calendar day short`, () => expect(medals(trained(days, addDays(end, -1)), 'bench-press')).not.toContain(tier.id))
  }

  it('dates a medal by the day it was reached, even when the app opens later', () => {
    const days = Array.from({ length: 12 }, (_, i) => addDays(START, i * 5)) // the 12th is day 55, after the 30-day gate
    expect(at(trained(days, addDays(START, 90)), 'bench-press', addDays(START, 90)).rungs[1].earnedOn).toBe(addDays(START, 55))
  })
  it('three years of training earn everything', () => {
    const now = t('2029-06-01'), r = SCENARIOS.find((s) => s.id === 'years')!.make(now)
    for (const s of STATIONS) {
      expect(medals(r, s.id).sort()).toEqual((['bronze', 'diamond', 'emerald', 'gold', 'silver'] satisfies TierId[]))
      expect(progressAt(r, s, dayKey(now)).next).toBeNull()
    }
  })
  it('does not need heavier lifts', () => {
    const r = trained(Array.from({ length: 12 }, (_, i) => addDays(START, i * 3)), addDays(START, 40))
    expect(medals(r, 'bench-press')).toContain('silver')
    expect(r.awards.filter((a) => a.kind === 'pr')).toEqual([])
  })
})

/** The stricter choice, kept possible: only live workouts from the first visit on. */
const STRICT = { ...STATION_RULES, beforeEnrolling: false, backfills: false }

describe('what counts', () => {
  it('counts one mixed workout at every station it trains', () => {
    const r = finishNow(enroll(t(START)), 'push', t(START), 'a')
    expect(medals(r, 'bench-press')).toEqual(['bronze'])
    expect(medals(r, 'dumbbells')).toEqual(['bronze'])
    expect(medals(r, 'pull-up-bar')).toEqual([])
    expect(streak(r, START)).toBe(1)
  })
  it('counts two workouts on one day once', () => {
    const r = settle({ ...enroll(t(START, '00:00')), sessions: [chest(START, '08:00'), chest(START, '19:00')] }, t(START, '23:00'))
    expect(stationDays(r, 'bench-press', START)).toEqual([START])
    expect(streak(r, START)).toBe(1)
  })
  it('ignores a retry of the same workout, and settling again', () => {
    const once = addSession(enroll(t(START, '00:00')), chest(START), t(START, '20:00'))
    expect(addSession(once, chest(START), t(START, '20:01'))).toBe(once)
    expect(settle(once, t(START, '20:02'))).toBe(once)
  })
  it('leaves out imports, unfinished workouts and warm-ups, and with strict rules backfills and anything before enrolling', () => {
    const base = chest(addDays(START, 1)), before = chest(addDays(START, -1))
    const warm = lift('Bench Press (Barbell)')
    const none: Session[] = [
      { ...base, source: 'import' }, { ...base, source: 'backfill' }, { ...base, ended_at: null }, before,
      { ...base, lifts: [{ ...warm, sets: warm.sets.map((s) => ({ ...s, type: 'warmup' as const })) }] },
      { ...base, lifts: [{ ...warm, sets: warm.sets.map((s) => ({ ...s, completed: false })) }] },
    ]
    for (const s of none) {
      const r = addSession(enroll(t(START)), s, t(addDays(START, 2)), STRICT)
      expect(r.awards).toEqual([])
      expect(dailyStreak(dayStatuses(r, STRICT), addDays(START, 1))).toBe(0)
    }
  })
  it('counts earlier and backfilled workouts, as coins do', () => {
    const r = addSession(enroll(t(START)), { ...chest(addDays(START, -3)), source: 'backfill' }, t(START))
    expect(medals(r, 'bench-press')).toEqual(['bronze'])
  })
  it('keeps a medal when the workout is deleted, or takes it back if the rules say recheck', () => {
    const r = addSession(enroll(t(START, '00:00')), chest(START), t(START, '20:00'))
    const kept = removeSession(r, START, t(START, '21:00'))
    expect(medals(kept, 'bench-press')).toEqual(['bronze'])
    expect(at(kept, 'bench-press', START).days).toBe(0)
    expect(removeSession(r, START, t(START, '21:00'), { ...STATION_RULES, afterEdit: 'recheck' }).awards).toEqual([])
  })
})

describe('milestones', () => {
  const day = (n: number) => t(addDays(START, n))
  it('records PRs and first tries at their own station', () => {
    let r = addSession(enroll(day(0)), session('a', day(0), 'chest', 100), day(0))
    expect(r.awards.filter((a) => a.kind !== 'medal')).toEqual([]) // the first workout is all new
    r = addSession(r, session('b', day(2), 'chest', 105), day(2))
    r = addSession(r, session('c', day(4), 'legs', 200), day(4))
    expect(at(r, 'bench-press', addDays(START, 4)).prs).toHaveLength(2)
    expect(at(r, 'squat-rack', addDays(START, 4)).tries).toHaveLength(3)
    expect(at(r, 'squat-rack', addDays(START, 4)).prs).toEqual([])
  })
  it('has to beat an import, and imports earn nothing', () => {
    const past = session('old', day(-9), 'chest', 150, 'import')
    let r = settle({ ...enroll(day(0)), sessions: [past] }, day(0))
    r = addSession(r, session('a', day(1), 'chest', 140), day(1))
    expect(at(r, 'bench-press', addDays(START, 1))).toMatchObject({ prs: [], tries: [] })
    r = addSession(r, session('b', day(2), 'chest', 155), day(2))
    expect(at(r, 'bench-press', addDays(START, 2)).prs).toHaveLength(2)
  })
})

describe('daily logging streak', () => {
  it('goes on through a logged rest day, which earns nothing', () => {
    const r = finishNow(enroll(t(START)), 'chest', t(START), 'a'), next = addDays(START, 1)
    const rested = logRest(r, t(next))
    expect(streak(rested, next)).toBe(2)
    expect(rested.awards).toBe(r.awards)
    expect(stationDays(rested, 'bench-press', next)).toEqual([START])
    expect(logRest(rested, t(next, '21:00'))).toBe(rested)
  })
  it('lets training replace a rest day without adding a day', () => {
    const rested = logRest(enroll(t(START, '08:00')), t(START, '09:00'))
    const r = finishNow(rested, 'legs', t(START), 'a')
    expect(dayStatuses(r).get(START)).toBe('trained')
    expect(streak(r, START)).toBe(1)
    expect(medals(r, 'squat-rack')).toEqual(['bronze'])
    // Deleting that workout brings the rest day back.
    expect(dayStatuses(removeSession(r, 'a', t(START, '20:00'))).get(START)).toBe('rest')
  })
  it('does not log rest on a training day', () => {
    const r = finishNow(enroll(t(START)), 'abs', t(START), 'a')
    expect(logRest(r, t(START, '20:00'))).toBe(r)
  })
  it('undoes a rest day', () => {
    const empty = enroll(t(START, '08:00')), r = logRest(empty, t(START))
    expect(undoRest(r, START)).toEqual(empty)
    expect(undoRest(empty, START)).toBe(empty)
  })
  it('stays blank on a missed day and starts again', () => {
    let r = finishNow(enroll(t(START)), 'chest', t(START), 'a')
    // Today still open doesn't break it. Yesterday missed does.
    expect(streak(r, addDays(START, 1))).toBe(1)
    expect(streak(r, addDays(START, 2))).toBe(0)
    r = finishNow(r, 'chest', t(addDays(START, 2)), 'b')
    expect(dayStatuses(r).has(addDays(START, 1))).toBe(false)
    expect(streak(r, addDays(START, 2))).toBe(1)
  })
})

describe('midnight and clock changes', () => {
  it('counts a workout across midnight on the day it started', () => {
    const r = addSession(enroll(t(START, '00:00')), chest(START, '23:40'), t(addDays(START, 1), '00:35'))
    expect(stationDays(r, 'bench-press', addDays(START, 1))).toEqual([START])
  })
  it('separates 11:59 PM from 12:00 AM', () => {
    const next = addDays(START, 1)
    const r = settle({ ...enroll(t(START, '00:00')), sessions: [chest(START, '23:59'), chest(next, '00:00')] }, t(next, '02:00'))
    expect(stationDays(r, 'bench-press', next)).toEqual([START, next])
  })
  it('logs rest on the new day right after midnight', () => {
    expect(logRest(enroll(t(START)), t(addDays(START, 1), '00:00')).rest).toEqual([addDays(START, 1)])
  })
  it('counts the 23-hour and the 25-hour day as one day each', () => {
    // 2026: clocks go forward on March 8 and back on November 1.
    expect(t('2026-03-09', '00:00') - t('2026-03-08', '00:00')).toBe(23 * 3600_000)
    for (const change of ['2026-03-08', '2026-11-01']) {
      const from = addDays(change, -1), to = addDays(change, 1)
      expect(daysBetween(from, to)).toBe(2)
      let r = enroll(t(from, '00:00'))
      for (const d of [from, change, to]) r = logRest(r, t(d, d === change ? '23:30' : '00:10'))
      expect(streak(r, to)).toBe(3)
    }
  })
  it('opens the 30-day gate on the right date across a clock change', () => {
    const first = '2026-02-20', days = Array.from({ length: 12 }, (_, i) => addDays(first, i))
    expect(medals(trained(days, '2026-03-21'), 'bench-press')).toEqual(['bronze'])
    expect(medals(trained(days, '2026-03-22'), 'bench-press')).toEqual(['bronze', 'silver'])
  })
  it('keeps the day when the phone moves to another time zone', () => {
    const s = chest(START, '23:30') // written down in New York
    process.env.TZ = 'Asia/Tokyo'
    try {
      expect(dayKey(s.started_at)).toBe(addDays(START, 1))
      const r = addSession(enroll(s.started_at - 1000), s, s.ended_at!)
      expect(stationDays(r, 'bench-press', dayKey(s.ended_at!))).toEqual([START])
    } finally { process.env.TZ = 'America/New_York' }
  })
})

describe('preview starting points', () => {
  const now = t('2026-12-25'), today = dayKey(now)
  const make = (id: string) => SCENARIOS.find((s) => s.id === id)!.make(now)
  it('sits one step short of Silver, by training or by time', () => {
    expect(at(make('count'), 'bench-press', today).next).toMatchObject({ id: 'silver', haveDays: 11, haveElapsed: 30 })
    expect(at(make('time'), 'bench-press', today).next).toMatchObject({ id: 'silver', haveDays: 12, haveElapsed: 29 })
    expect(medals(settle(make('time'), t(addDays(today, 1))), 'bench-press')).toContain('silver')
  })
})
