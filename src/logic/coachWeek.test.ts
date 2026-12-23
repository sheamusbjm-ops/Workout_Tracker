import { describe, expect, it } from 'vitest'
import { BENCH, CABLE, daysAgo, NOW, review, ROW, snap, SQUAT, type Log } from './coach.fixture'
import { fatigueSigns, proposeChanges } from './coachChanges'
import { lastFullWeek } from './coachData'
import { liftPoints, stall } from './coachLifts'
import { weekSummary, weightTrend } from './coachWeek'

const week = lastFullWeek(NOW) // Mon Dec 14 – Sun Dec 20, i.e. 3–9 days ago
const text = (s: ReturnType<typeof weekSummary>) => s.sections.flatMap((x) => x.points.map((p) => p.text)).join(' ')
const every = (id: number, n: number, w: number, r: number): Log[] => [4, 7, 11, 14, 18, 21, 25, 28].map((d) => [d, id, n, w, r])

describe('weekSummary', () => {
  it('makes no claims from an empty log', () => {
    const s = weekSummary(snap([]), week)
    expect(s.headline).toBe('No workouts logged this week.')
    expect(s.sections).toEqual([])
    expect(proposeChanges(snap([]), week)).toEqual([])
  })
  it('stays modest after a single workout', () => {
    const s = weekSummary(snap([[5, BENCH, 3, 100, 8]]), week)
    expect(s.stats).toMatchObject({ workouts: 1, sets: 3, bests: 0 })
    expect(text(s)).not.toMatch(/best|under/i)
    expect(s.unseen.join(' ')).toMatch(/Sleep.*Bodyweight.*Nutrition/s)
  })
  it('counts a new best only when there is something to beat', () => {
    const s = weekSummary(snap([[20, BENCH, 3, 100, 8], [12, BENCH, 3, 100, 9], [5, BENCH, 3, 105, 9]]), week)
    expect(s.headline).toBe('1 new best in 1 workout.')
    expect(text(s)).toContain('105 lb for 9 reps')
  })
  it('never compares cable lifts without a machine tag', () => {
    const s = weekSummary(snap([[20, CABLE, 3, 20, 10], [12, CABLE, 3, 25, 10], [5, CABLE, 3, 60, 10]]), week)
    expect(s.stats.bests).toBe(0)
    expect(s.unseen.join(' ')).toContain('Tag machine')
  })
  it('leaves this week open while it is running', () => {
    const s = weekSummary(snap([[1, BENCH, 3, 100, 8]]), lastFullWeek(NOW + 7 * 86_400_000))
    expect(s.partial).toBe(true)
    expect(s.headline).toBe('1 workout so far.')
  })
  it('needs three full food days, and reads protein against the target', () => {
    const day = (d: number, protein_g: number, looks_partial = false) => ({
      day: `2026-12-${d}`, totals: { kcal: 2500, protein_g, carbs_g: 0, fat_g: 0 }, target: { kcal: 2600, protein_g: 160 }, entry_count: 4, looks_partial,
    })
    const log: Log[] = [[5, BENCH, 3, 100, 8]]
    expect(weekSummary(snap(log, { nutrition: [day(14, 100), day(15, 100), day(16, 20, true)] }), week).unseen.join()).toContain('3 fully logged days')
    const s = weekSummary(snap(log, { nutrition: [day(14, 100), day(15, 110), day(16, 120)] }), week)
    expect(text(s)).toContain('Protein averaged 110 g')
    expect(s.focus[0]).toContain('50 g')
  })
  it('needs several weigh-ins for a trend', () => {
    const bw = (ago: number, weight: number) => ({ date: daysAgo(ago), weight, unit: 'lb' as const })
    expect(weightTrend(snap([], { bodyweights: [bw(5, 180), bw(4, 176)] }), NOW)).toBeNull()
    const t = weightTrend(snap([], { bodyweights: [bw(21, 183), bw(14, 182), bw(7, 181)] }), NOW)
    expect(t).toMatchObject({ latest: 181, perWeek: -1 })
  })
})

describe('proposeChanges', () => {
  const kinds = (s: ReturnType<typeof snap>, d: Parameters<typeof proposeChanges>[2] = []) => proposeChanges(s, week, d).map((p) => p.key)

  it('puts repeated pain first and swaps the lift', () => {
    const s = snap(every(BENCH, 3, 100, 8), { reviews: [review(4, { lift_feel: { [BENCH]: 'pain' } }), review(7, { lift_feel: { [BENCH]: 'pain' } })] })
    const [first] = proposeChanges(s, week)
    expect(first.key).toBe(`swap-${BENCH}`)
    expect(first.title).toContain('Bench Press (Dumbbell)')
    expect(first.reason).toMatch(/doctor or physical therapist/)
  })
  it('never adds weight to a lift that hurt or was a grind', () => {
    const at = (feel: 'pain' | 'grind') => snap(every(BENCH, 3, 100, 10), { reviews: [review(4, { lift_feel: { [BENCH]: feel } })] })
    for (const f of ['pain', 'grind'] as const) expect(kinds(at(f)).filter((k) => k.startsWith('load-'))).toEqual([])
  })
  it('offers a light week on two separate signs, and nothing that adds work', () => {
    const s = snap(every(BENCH, 3, 100, 10), { reviews: [4, 7].map((d) => review(d, { energy: 1, effort: 10 })) })
    expect(fatigueSigns(s, week)).toHaveLength(2)
    expect(kinds(s)).toEqual(['light-week'])
    expect(kinds(snap(every(BENCH, 3, 100, 10), { reviews: [4, 7].map((d) => review(d, { energy: 1 })) }))).not.toContain('light-week')
  })
  it('spots a stall and explains it', () => {
    const s = snap([[30, ROW, 3, 135, 8], [26, ROW, 3, 145, 8], [20, ROW, 3, 140, 8], [12, ROW, 3, 140, 8], [5, ROW, 3, 140, 8]])
    expect(stall(liftPoints(s, ROW), NOW)).toMatchObject({ sessions: 3, weeks: 3 })
    const p = proposeChanges(s, week).find((x) => x.key === `lighter-${ROW}`)!
    expect(p.change).toMatchObject({ kind: 'load', from: 140, to: 125 })
    expect(p.reason).toContain('3 sessions over 3 weeks')
  })
  it('adds a set for a low muscle, but not when workouts are being missed', () => {
    const s = snap(every(SQUAT, 3, 200, 6))
    expect(kinds(s).some((k) => k.startsWith('volume-'))).toBe(true)
    const missing = { ...s, profile: { ...s.profile, training_days: 5 } }
    expect(kinds(missing).some((k) => k.startsWith('volume-'))).toBe(false)
    expect(weekSummary(missing, week).focus[0]).toContain('goal of 5')
  })
  it('gives at most three, one per lift, and respects a recent no', () => {
    const s = snap([...every(BENCH, 3, 100, 10), ...every(ROW, 3, 100, 10), ...every(SQUAT, 3, 200, 10)])
    const all = proposeChanges(s, week)
    expect(all).toHaveLength(3)
    expect(new Set(all.map((p) => (p.change as { exerciseId: number }).exerciseId)).size).toBe(3)
    expect(kinds(s, [{ key: all[0].key, status: 'skipped', decided_at: daysAgo(2) }])).not.toContain(all[0].key)
  })
})
