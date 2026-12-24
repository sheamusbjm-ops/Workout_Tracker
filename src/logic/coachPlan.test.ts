import { describe, expect, it } from 'vitest'
import { ASSISTED, BENCH, CABLE, daysAgo, DB_BENCH, NOW, review, ROW, sets, snap, SQUAT, type Log } from './coach.fixture'
import { addDays, type CoachSnapshot } from './coachData'
import { applyTargets, buildPlan, dayTargets, liftTarget, lightWeeksFor, planCheck, planState, planWeek, weekPlans } from './coachPlan'
import { goalWeight, weeksIn } from './coachPlanChat'
import { coachFacts } from './coachFacts'
import { ruleReply } from './coachRules'

const steady: Log[] = [2, 4, 7, 9, 11, 14, 16, 18, 21, 23, 25, 28].flatMap((d): Log[] => [[d, BENCH, 3, 135, 8], [d, ROW, 3, 115, 8], [d, SQUAT, 3, 225, 8]])
const who = (o: Partial<CoachSnapshot['profile']>, log = steady) => snap(log, { profile: { ...snap([]).profile, ...o } })
const row = (exerciseId: number, repMin = 6, repMax = 10) => ({ rowId: 1, exerciseId, sets: 3, repMin, repMax })
const target = (log: Log[], id = BENCH, o: Partial<CoachSnapshot> = {}, r = row(id)) => liftTarget(snap(log, o), 10, r)!
/** A plan that began `ago` days back. */
const running = (s: CoachSnapshot, ago: number, o: Parameters<typeof buildPlan>[1] = {}): CoachSnapshot => {
  const from = new Date(daysAgo(ago)).setHours(0, 0, 0, 0), plan = buildPlan(s, o)!.plan
  return { ...s, plan: { ...plan, id: 5, from, until: addDays(from, 7 * plan.weeks) } }
}

describe('building a plan', () => {
  it('needs a routine', () => { expect(buildPlan(snap(steady, { routine: [] }))).toBeNull() })
  it.each([[4, []], [5, []], [6, [4]], [8, [5]], [12, [4, 9]]])('%i weeks has light weeks %j', (n, light) => { expect(lightWeeksFor(n, false)).toEqual(light) })
  it('never puts a light week first or last, and gives beginners none', () => {
    for (let n = 4; n <= 12; n++) { for (const w of lightWeeksFor(n, false)) { expect(w).toBeGreaterThan(2); expect(w).toBeLessThan(n) } expect(lightWeeksFor(n, true)).toEqual([]) }
  })
  it('asks for days the person can manage, not the ones they wish for', () => {
    const few: Log[] = [3, 10, 17, 24, 31].map((d) => [d, BENCH, 3, 135, 8])
    expect(buildPlan(who({ training_days: 5 }, few))!.plan.perWeek).toBe(2)
    expect(buildPlan(who({ training_days: 3 }))!.plan.perWeek).toBe(3)
    expect(buildPlan(who({ training_days: 4 }, []))!.plan.perWeek).toBe(4)
  })
  it('goes heavier only for strength, only on barbell lifts they know, never under 18 or on a sore area', () => {
    const ranges = (o: Partial<CoachSnapshot['profile']>) => buildPlan(who({ goal: 'strength', experience: 'intermediate', ...o }))!.plan.ranges.map((r) => r.exerciseId)
    expect(ranges({})).toEqual([BENCH])
    expect(ranges({ injuries: ['Shoulder'] })).not.toContain(BENCH)
    expect(ranges({ age: 16 })).toEqual([])
    expect(ranges({ experience: 'beginner' })).toEqual([])
    expect(ranges({ goal: 'muscle' })).toEqual([])
  })
  it('adds sets to what was asked for, one at a time, never past five', () => {
    const { adds, focus } = buildPlan(who({ training_days: 3 }), { focus: ['chest'] })!.plan
    expect(focus).toEqual(['chest'])
    expect(adds.map((a) => [a.exerciseId, a.week, a.to])).toEqual([[BENCH, 2, 4], [BENCH, 4, 5]])
  })
  it('leaves an injured area alone even when asked, and says so', () => {
    const d = buildPlan(who({ injuries: ['Shoulder'] }), { focus: ['chest'] })!
    expect(d.plan.adds).toEqual([])
    expect(d.heads.join(' ')).toMatch(/shoulder/)
  })
  it('has no fat-loss plan under 18', () => {
    for (const goal of ['fat_loss', 'recomp'] as const) expect(['health', 'muscle']).toContain(buildPlan(who({ age: 15, goal }))!.plan.goal)
    expect(JSON.stringify(buildPlan(who({ age: 15, goal: 'fat_loss' })))).not.toMatch(/fat comes off|lose/)
  })
})

describe('what to lift next', () => {
  it('adds weight when every set reached the top', () => { expect(target([[3, BENCH, 3, 135, 10]])).toMatchObject({ kind: 'up', from: 135, to: 140, reps: 6 }) })
  it('otherwise keeps the weight and asks for a rep', () => { expect(target([[3, BENCH, 3, 135, 8]])).toMatchObject({ kind: 'reps', from: 135, to: 135 }) })
  it('waits when the top was a grind, and backs off after pain', () => {
    const r = (f: 'grind' | 'pain') => target([[3, BENCH, 3, 135, 10]], BENCH, { reviews: [review(3, { lift_feel: { [BENCH]: f } })] })
    expect(r('grind')).toMatchObject({ kind: 'hold', to: 135 })
    expect(r('pain')).toMatchObject({ kind: 'down', to: 110 })
  })
  it('does not keep backing off for pain from an older session', () => {
    expect(target([[10, BENCH, 3, 135, 8], [3, BENCH, 3, 115, 8]], BENCH, { reviews: [review(10, { lift_feel: { [BENCH]: 'pain' } })] }).kind).not.toBe('down')
  })
  it('starts lighter after time off', () => {
    expect(target([[15, BENCH, 3, 200, 10]])).toMatchObject({ kind: 'down', to: 180 })
    expect(target([[40, BENCH, 3, 200, 10]])).toMatchObject({ kind: 'down', to: 160 })
    expect(target([[13, BENCH, 3, 200, 10]]).kind).toBe('up')
  })
  it('drops 10% after falling short twice, then builds back instead of dropping again', () => {
    expect(target([[7, BENCH, 3, 200, 4], [3, BENCH, 3, 200, 4]])).toMatchObject({ kind: 'down', to: 180, reps: 6 })
    expect(target([[3, BENCH, 3, 200, 4]]).kind).toBe('reps')
    expect(target([[10, BENCH, 3, 200, 4], [7, BENCH, 3, 200, 4], [3, BENCH, 3, 180, 6]])).toMatchObject({ kind: 'reps', to: 180 })
  })
  it('does not make a big jump on a small weight until the reps are there', () => {
    expect(target([[3, BENCH, 3, 20, 10]])).toMatchObject({ kind: 'reps', to: 20 })
    expect(target([[3, BENCH, 3, 20, 12]])).toMatchObject({ kind: 'up', to: 25 })
  })
  it('jumps to a weight that fits when reps are far past the range, in small steps, by 15% at most', () => {
    expect(target([[3, BENCH, 3, 155, 9]], BENCH, {}, row(BENCH, 4, 6))).toMatchObject({ kind: 'up', to: 165 })
    expect(target([[3, BENCH, 3, 200, 25]]).to).toBe(225)
  })
  it('handles bodyweight, assisted, first-time and odd weights', () => {
    expect(target([[3, BENCH, 3, null, 10]])).toMatchObject({ kind: 'reps', to: null })
    expect(target([[3, ASSISTED, 3, 60, 10]], ASSISTED)).toMatchObject({ kind: 'up', from: 60, to: 55 })
    expect(target([[15, ASSISTED, 3, 60, 8]], ASSISTED).kind).toBe('reps')
    expect(target([], DB_BENCH)).toMatchObject({ kind: 'new', to: null })
    expect(target([[15, BENCH, 3, 5, 8]]).to).toBeGreaterThan(0)
    expect(target([[15, BENCH, 3, 42.5, 8]]).to).toBe(35)
  })
  it('gives every lift a clean reason', () => {
    for (const reps of [1, 5, 8, 10, 14, 30]) for (const w of [null, 5, 45, 137.5, 500]) for (const ago of [1, 15, 60]) {
      const t = target([[ago + 7, BENCH, 3, w, reps], [ago, BENCH, 3, w, reps]])
      expect(t.reason).toMatch(/^[A-Z].*\.$/)
      expect(t.reason).not.toMatch(/undefined|NaN|null|Infinity/)
      if (t.to !== null) expect(t.to).toBeGreaterThan(0)
    }
  })
})

describe('filling in a workout', () => {
  const fill = (xs: [number | null, number, string?][]) => [{ exercise_id: BENCH, variant: null, sets: xs.map(([weight, reps, type = 'normal']) => ({ weight, unit: 'lb' as const, reps, type })) }]
  const go = (xs: [number | null, number, string?][], log: Log[]) => applyTargets(fill(xs), [target(log)], new Map([[BENCH, 10]]))[0].sets.map((x) => `${x.weight}x${x.reps}`)
  it('moves top sets and leaves warm-ups and back-off sets', () => {
    expect(go([[45, 10, 'warmup'], [135, 10], [135, 10], [115, 12]], [[3, BENCH, 3, 135, 10]])).toEqual(['45x10', '140x6', '140x6', '115x12'])
  })
  it('adds one rep to the first set with room', () => { expect(go([[135, 10], [135, 8], [135, 7]], [[3, BENCH, 3, 135, 8]])).toEqual(['135x10', '135x9', '135x7']) })
  it('gives an extra set once, then lets the log decide', () => {
    const base = who({ training_days: 3 })
    const s = running(base, 7, { focus: ['chest'] })
    const at = (x: CoachSnapshot) => dayTargets(x, x.plan!, 10).find((t) => t.exerciseId === BENCH)!.sets
    expect(planWeek(s.plan!, NOW)).toBe(2)
    expect(at({ ...s, sessions: new Map([[BENCH, [{ workoutId: 9, date: daysAgo(9), splitDayId: 10, variant: null, sets: sets(3, 135, 8) }]]]) })).toBe(4)
    expect(at({ ...s, sessions: new Map([[BENCH, [{ workoutId: 9, date: NOW - 1000, splitDayId: 10, variant: null, sets: sets(3, 135, 8) }]]]) })).toBeNull()
  })
})

describe('following a plan', () => {
  it('knows the week, and when it is over', () => {
    const s = running(who({ training_days: 3 }), 14)
    expect(planWeek(s.plan!, NOW)).toBe(3)
    expect(planState(s)).toBe('running')
    expect(planState({ ...s, now: s.plan!.until })).toBe('finished')
    expect(weekPlans(s.plan!, () => 'x')).toHaveLength(8)
  })
  it('counts only finished weeks against the plan', () => {
    const c = planCheck(running(who({ training_days: 3 }), 14), running(who({ training_days: 3 }), 14).plan!)
    expect([c.week, c.done, c.planned, c.proposal]).toEqual([3, 6, 6, null])
  })
  it('suggests fewer days when workouts keep being missed', () => {
    const s = running(who({ training_days: 3 }, [[3, BENCH, 3, 135, 8], [9, BENCH, 3, 135, 8], [16, BENCH, 3, 135, 8], [20, BENCH, 3, 135, 8]]), 21, { perWeek: 4 })
    // week 5 is light, so put that out of reach first
    const p = { ...s.plan!, light: [] }
    expect(planCheck(s, p).proposal?.change).toMatchObject({ kind: 'plan-edit', perWeek: { from: 4, to: 2 } })
  })
  it('offers to skip a light week for someone already rested', () => {
    const s = running(who({ training_days: 3 }, [[3, BENCH, 3, 135, 8], [12, BENCH, 3, 135, 8]]), 23, { perWeek: 3 })
    expect(planCheck(s, s.plan!).proposal?.change).toMatchObject({ light: { from: [5], to: [] } })
  })
  it('offers to bring the light week forward when tired', () => {
    const tired = [2, 4, 7, 9].map((d) => review(d, { energy: 1, effort: 10 }))
    const s = { ...running(who({ training_days: 3 }), 9), reviews: tired }
    expect(planCheck(s, s.plan!).proposal?.change).toMatchObject({ light: { from: [5], to: [3] } })
  })
})

describe('planning questions in chat', () => {
  const s = who({ training_days: 3, experience: 'intermediate' })
  const ask = (text: string, x = s, lastTopic: string | null = null) => ruleReply({ text, snapshot: x, history: [], lastTopic })
  it.each([
    ['in 6 weeks', 6], ['an 8 week plan', 8], ['a three month plan', 13], ['in 10 days', 1], ['next month', 4], ['train 3 days a week', null], ['I missed 2 weeks', null], ['by March 1', 10], ['twelve weeks', 12],
  ])('%s is %s weeks', (t, n) => { expect(weeksIn(t, NOW)).toBe(n) })
  it.each([['bench to 225', 225, 1], ['bench two plates', 225, 1], ['bench 185 for 5', 185, 5], ['squat 140kg', 140, 1]])('%s', (t, weight, reps) => { expect(goalWeight(t)).toMatchObject({ weight, reps }) })
  it.each([
    ['I want to look my best in 6 weeks', 'plan'], ['make me a plan', 'plan'], ['build me an 8 week program', 'plan'], ['get me ready for vacation', 'plan'], ['I want to get stronger', 'plan'],
    ['how do I get my bench to 225?', 'goal_lift'], ['how long until I bench 200?', 'goal_lift'], ['am I on track?', 'on_track'], ['what should I lift next?', 'next_lifts'],
    ['why am I going lighter this week?', 'weight_why'], ['I missed a week, what now?', 'time_off'], ['I was sick last week', 'time_off'], ['is my program any good?', 'routine_check'],
    ['when do I add weight?', 'when_up'], ['what should I lift in week 3?', 'week_n'], ['how much should I eat to get bigger', 'calories'],
    // still theirs
    ['what is the plan for this week', 'focus'], ['bench hurts', 'pain'], ['What if I only have 30 minutes?', 'short_time'], ['how was last week', 'week'], ['how do I lose 10 pounds', 'calories'],
  ])('%s goes to %s', (t, topic) => { expect(ask(t).topic?.split(':')[0]).toBe(topic) })
  it('offers the plan on a card, with the length asked for', () => {
    expect(ask('I want to look my best in 6 weeks').proposal?.change).toMatchObject({ kind: 'plan', weeks: 6 })
    expect(ask('plan the next 30 weeks').proposal?.change).toMatchObject({ weeks: 12 })
    expect(ask('wedding in 10 days, help me look good').proposal).toBeNull()
  })
  it('does not promise a date it cannot back up', () => {
    expect(ask('how long until I bench 225?', snap([[3, BENCH, 3, 135, 8]])).text).toMatch(/can't put a date/)
    expect(ask('how long until I bench 315?').text).toMatch(/isn't moving/)
    const up = snap([28, 21, 14, 7].map((d, i): Log => [d, BENCH, 3, 155 + 5 * i, 8]))
    expect(ask('how long until I bench 235?', up).text).toMatch(/roughly \d+ to \d+ weeks.*estimate/)
  })
  it('explains the plan when asked why, and has no second card for a weight', () => {
    expect(ask('why?', s, 'plan').topic).toBe('plan_why')
    const top = running(who({ training_days: 3 }, [[3, BENCH, 3, 135, 10]]), 3)
    const r = ask('what am I ready to go up on?', top)
    expect(r.proposal).toBeNull()
    expect(r.text).toMatch(/from 135 lb to 140 lb/)
  })
  it('tells the AI about the plan', () => {
    const x = running(s, 14)
    expect(coachFacts(x, ask('am I on track?', x))).toMatch(/Plan they accepted: 8 weeks/)
    expect(coachFacts(x, ask('am I on track?', x)).length).toBeLessThan(9000)
  })
  it('answers with an empty log and with no routine', () => {
    for (const x of [who({}, []), { ...who({}, []), routine: [], nextDayId: null }]) for (const q of ['make me a plan', 'am I on track?', 'what do I lift next?', 'why this weight?', 'is my program good?', 'bigger arms', 'how long until I bench 225', 'I missed a month', 'what do I do in week 9', 'when do I add weight', 'why this plan']) {
      expect(ask(q, x).text, q).not.toMatch(/undefined|NaN|null|Infinity/)
    }
  })
  it('leaves cable lifts out of dates', () => { expect(ask('how long until I lateral raise 40', snap([[3, CABLE, 3, 20, 12]])).text).toMatch(/can't put a date/) })
})
