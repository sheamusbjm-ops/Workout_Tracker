// Planning questions in chat: making a plan, how it is going, why a weight changed, how long a goal will take,
// and what to do after time off. Same rules as the plan itself, so chat and plan never disagree.
import type { Goal } from '../db/types'
import type { Muscle } from '../db/muscles'
import { fmtWeight, plural } from '../format'
import { moreVolumeProposal, muscleName, WEEKLY_SETS_GOAL } from './coachChanges'
import { addDays, DAY_MS, inLightWeek, isMinor, knownAdult, listWords, round1, type CoachExercise, type CoachPlan, type CoachSnapshot } from './coachData'
import type { CoachReply, CoachRequest } from './coachEngine'
import { liftPoints } from './coachLifts'
import {
  buildPlan, dayTargets, liftTarget, MAX_WEEKS, MIN_WEEKS, PLAN_GOALS, planCheck, planProposal, planWeek, realisticDays, routineVolume, runningPlan, timesAWeek, weekPlans,
  type LiftTarget,
} from './coachPlan'
import { convert, epley } from './progress'

type Out = Partial<CoachReply> & { text: string }
const PLAN_LINK = { label: 'Open your plan', href: '#/coach/plan' }
const LOOK_LINK = { label: 'Look at it week by week', href: '#/coach/plan' }

// ---- Reading the message ----

const NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, couple: 2, few: 3 }
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** Weeks named in a message: "in 6 weeks", "a 3 month plan", "by March 14". Null if there is no time in it. */
export function weeksIn(text: string, now: number): number | null {
  const t = text.toLowerCase()
  const n = /\b(\d{1,3}|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|couple|few)(?: of)?[ -]*(days?|weeks?|wks?|months?)\b(?! (?:(?:a|per|each) week|ago|off|now)\b)/.exec(t)
  if (n && !/\b(days?|times?|x|workouts?) $/.test(t.slice(0, n.index)) && !/\b(missed|skipped|took|lost|every|last|past)\b[^.?!]*$/.test(t.slice(0, n.index))) {
    const count = NUMBERS[n[1]] ?? Number(n[1])
    if (n[2].startsWith('month')) return Math.round(count * 4.345)
    // "3 days" is how often, not how long, unless it says "in 3 days"
    if (!n[2].startsWith('day')) return count
    if (/\bin (about )?$/.test(t.slice(0, n.index))) return Math.max(1, Math.round(count / 7))
  }
  if (/\bnext month\b/.test(t)) return 4
  const d = new RegExp(`\\b(?:by|before|until|for|on|in) (?:the )?(?:(?:end|middle|start) of )?(${MONTHS.join('|')})[a-z]*\\.?(?: (\\d{1,2}))?\\b`).exec(t)
  if (d) {
    const today = new Date(now)
    const month = MONTHS.indexOf(d[1])
    const date = new Date(today.getFullYear(), month, d[2] ? Number(d[2]) : 1)
    if (date.getTime() <= now) date.setFullYear(date.getFullYear() + 1)
    return Math.max(1, Math.round((date.getTime() - now) / (7 * DAY_MS)))
  }
  return null
}

const daysIn = (t: string): number | null => {
  const m = /\b([1-7]|one|two|three|four|five|six|seven)( ?x| times| days?| workouts?)( a| per| each)? ?(week)?\b/.exec(t)
  return m && (m[3] || m[4] || /\b(only|just|can)\b/.test(t)) ? NUMBERS[m[1]] ?? Number(m[1]) : null
}

function goalIn(t: string): Goal | null {
  if (/\b(strong\w*|strength|powerlift\w*|1rm|max)\b/.test(t)) return 'strength'
  if (/\b(lose (fat|weight)|fat loss|cut|cutting|lean(er)?|shred\w*|slim\w*|ripped|diced|peeled)\b/.test(t)) return 'fat_loss'
  if (/\b(big(ger)?|muscles?|mass|size|bulk\w*|grow|jacked|swole|yoked|buff|gains|hypertrophy)\b/.test(t)) return 'muscle'
  return null
}

/** The heavier weight named as a goal: "bench to 225", "squat 140 kg for 5". */
export function goalWeight(t: string): { weight: number; reps: number; unit: 'lb' | 'kg' | null } | null {
  const plates: Record<string, number> = { one: 135, '1': 135, two: 225, '2': 225, three: 315, '3': 315, four: 405, '4': 405 }
  const p = /\b(one|two|three|four|[1-4]) plates?\b/.exec(t)
  if (p) return { weight: plates[p[1]], reps: 1, unit: 'lb' }
  const m = /\b(\d{2,3}(?:\.5)?) ?(lbs?|pounds?|kgs?|kilos?)?\b(?! ?(weeks?|days?|months?|min\w*|reps?|%|percent|calories|g\b))(?: ?(?:x|for) ?(\d{1,2})\b(?! ?(weeks?|days?|months?)))?/.exec(t)
  if (!m) return null
  return { weight: Number(m[1]), reps: m[4] ? Number(m[4]) : 1, unit: m[2] ? (m[2].startsWith('k') ? 'kg' : 'lb') : null }
}

// ---- Shared pieces ----

const dayName = (ts: number) => new Date(ts).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

export function targetText(t: LiftTarget): string {
  const w = (n: number | null) => (n === null ? 'bodyweight' : `${fmtWeight(n)} ${t.unit}`)
  if (t.kind === 'new') return 'first time'
  return t.from !== t.to ? `${w(t.from)} to ${w(t.to)}` : w(t.to)
}

/** Next target for one lift on the day it comes up next. */
export function nextTarget(s: CoachSnapshot, exerciseId: number): LiftTarget | null {
  const days = [...s.routine.filter((d) => d.id === s.nextDayId), ...s.routine]
  const p = runningPlan(s)
  for (const d of days) {
    const row = d.rows.find((r) => r.exerciseId === exerciseId)
    if (row) return (p && dayTargets(s, p, d.id).find((t) => t.exerciseId === exerciseId)) ?? liftTarget(s, d.id, row)
  }
  return null
}

function status(s: CoachSnapshot, p: CoachPlan): Out {
  const c = planCheck(s, p)
  const week = weekPlans(p, (id) => s.exercises.get(id)?.name ?? 'a lift')[c.week - 1]
  const up = c.lifts.filter((l) => l.percent >= 1), down = c.lifts.filter((l) => l.percent <= -5)
  const parts = [`You're in week ${c.week} of ${p.weeks}${week.kind === 'light' ? ', a light week' : ''}, with ${c.thisWeek} of ${plural(p.perWeek, 'workout')} done this week.`]
  if (c.planned > 0) {
    const share = c.done / c.planned
    parts.push(`Before that you did ${c.done} of ${c.planned} planned workouts${share >= 0.85 ? ', so yes, you\'re on track' : share >= 0.6 ? '. Close, but the missed days are what to fix' : '. Missed days are holding this back more than anything else'}.`)
  } else parts.push('It\'s early, so just get this week\'s workouts in.')
  if (up.length > 0) parts.push(`Up since you started: ${listWords(up.slice(0, 2).map((l) => `${s.exercises.get(l.exerciseId)!.name} ${l.percent}%`))}.`)
  if (down.length > 0) parts.push(`${listWords(down.slice(0, 2).map((l) => s.exercises.get(l.exerciseId)!.name))} ${down.length === 1 ? 'is' : 'are'} down, so watch sleep and food there.`)
  return { text: parts.join(' '), links: [PLAN_LINK], proposal: c.proposal, chips: ['What do I lift next?', 'Why these weights?'] }
}

// ---- Answers ----

export function planAnswer({ snapshot: s, text }: CoachRequest, muscles: readonly Muscle[]): Out {
  const t = text.toLowerCase()
  const running = runningPlan(s)
  const asked = weeksIn(t, s.now)
  if (!s.routine.some((d) => d.rows.length > 0)) {
    return { text: 'I build plans on top of your routine, and yours has no lifts yet. Set up your days first, then ask me again.', links: [{ label: 'Set up your split', href: '#/splits' }] }
  }
  const days = daysIn(t)
  // On a plan already: adjust it, or add one thing, before offering to start over.
  if (running && asked === null && days !== null && !/\b(new|different|another|start over)\b/.test(t)) {
    return days === running.perWeek ? { text: `Your plan is already built around ${plural(days, 'workout')} a week, so nothing needs to change.`, links: [PLAN_LINK] }
      : {
        text: `That works. Your routine stays in the same order and just moves ${days < running.perWeek ? 'more slowly' : 'faster'}. I can set your plan to ${days} a week.`, links: [PLAN_LINK],
        proposal: {
          key: `plan-${running.id}-days-${days}`, title: `Plan for ${plural(days, 'workout')} a week`, reason: `You told me ${days} a week is what fits now. The plan has ${running.perWeek}.`,
          change: { kind: 'plan-edit', planId: running.id, perWeek: { from: running.perWeek, to: days } },
        },
      }
  }
  if (muscles.length > 0 && asked === null && (running || !/\b(plan|program|block)\b/.test(t))) {
    const extra = oneMore(s, muscles)
    if (extra) return extra
  }
  const other = goalIn(t)
  if (running && asked === null && muscles.length === 0 && (other === null || other === running.goal) && !/\b(new|different|another|change|make|build|create|start over)\b/.test(t)) return status(s, running)
  if (asked !== null && asked < 3) {
    return {
      text: `${plural(asked, 'week')} is too short to build much muscle, so don't try to cram. Keep your normal weights, hit every workout, sleep 7 or more hours and take the last two days easy. Extra work now would only leave you sore.${isMinor(s.profile) ? '' : ' Skip crash diets too. They mostly take water and strength.'}`,
      chips: ['Make me an 8-week plan', 'What should I do today?'],
    }
  }
  const look = /\b(look|vacation|holiday|beach|wedding|summer|photos?|reunion|trip)\b/.test(t)
  const goal = other ?? s.profile.goal ?? (look && knownAdult(s.profile) ? 'recomp' : 'muscle')
  const weeks = asked === null ? undefined : Math.min(MAX_WEEKS, Math.max(MIN_WEEKS, asked))
  const focus = muscles.length > 2 ? [...muscles].sort((a, b) => (volume(s).get(a) ?? 0) - (volume(s).get(b) ?? 0)).slice(0, 2) : muscles
  const draft = buildPlan(s, { goal, weeks, focus, ...(days !== null && { perWeek: Math.min(6, days) }) })!
  const p = draft.plan
  if (muscles.length > 0 && p.focus.length === 0) {
    const extra = oneMore(s, focus)
    if (extra) return extra
  }
  const parts = [`Here's ${p.weeks === 8 || p.weeks === 11 ? 'an' : 'a'} ${p.weeks}-week plan to ${PLAN_GOALS[p.goal].charAt(0).toLowerCase()}${PLAN_GOALS[p.goal].slice(1)}, built on your own routine and log.`]
  if (asked !== null && asked > MAX_WEEKS) parts.push(`I plan up to ${MAX_WEEKS} weeks at a time, then build the next one from how it went.`)
  else if (asked !== null && asked < MIN_WEEKS) parts.push(`That is a little longer than you have, and the first ${asked} weeks are the ones that count.`)
  const extra = p.focus.length > 0 ? `The biggest change is more work for your ${listWords(p.focus.map(muscleName))}.` : p.ranges.length > 0 ? 'The biggest change is heavier sets on your main barbell lifts.' : 'The biggest change is that every workout has a target to beat.'
  parts.push(extra)
  if (muscles.length > 0 && p.focus.length === 0) parts.push(...draft.heads.filter((h) => muscles.some((m) => h.includes(muscleName(m)))).slice(0, 1))
  if (look) parts.push(p.goal === 'fat_loss' || p.goal === 'recomp' ? 'For how you look, food matters as much as lifting, so hit your protein every day.' : 'Shoulders, back and arms change how you look the most, so don\'t skip those days.')
  if (running) parts.push('Starting it ends the plan you\'re on now.')
  return { text: parts.join(' '), proposal: planProposal(draft, s), links: [LOOK_LINK], chips: ['Why this plan?', 'What do I lift next?'] }
}

/** "Bigger arms": where that muscle stands and one change that helps. Null if there is nothing useful to add. */
function oneMore(s: CoachSnapshot, muscles: readonly Muscle[]): Out | null {
  const vol = volume(s)
  const by = muscles.map((m) => ({ m, n: Math.round(vol.get(m) ?? 0) })).sort((a, b) => a.n - b.n)
  const proposal = moreVolumeProposal(s, by[0].m, by[0].n)
  if (!proposal) return null
  return {
    text: `At ${plural(realisticDays(s).days, 'workout')} a week your routine gives ${listWords(by.map((x) => `${muscleName(x.m)} ${x.n}`))} hard sets. About ${WEEKLY_SETS_GOAL} is a good target for growth.${by[0].n < WEEKLY_SETS_GOAL ? ` I'd start with ${muscleName(by[0].m)}, one step at a time.` : ' You\'re there already, so adding reps and weight matters more than adding sets. If you still want more, here is where I\'d put it.'} Then eat enough protein and give it a couple of months.`,
    proposal: { ...proposal, reason: `Your routine gives ${muscleName(by[0].m)} about ${by[0].n} hard sets a week. ${by[0].n < WEEKLY_SETS_GOAL ? `Around ${WEEKLY_SETS_GOAL} suits growth, so this is a small step toward it.` : 'You asked for more, so this adds a little.'}` },
    chips: runningPlan(s) ? ['Am I on track?'] : [`Make me a plan for bigger ${muscles.length > 1 && muscles.includes('biceps') ? 'arms' : muscleName(by[0].m)}`],
  }
}
const volume = (s: CoachSnapshot) => routineVolume(s, realisticDays(s).days)

export function whyPlan({ snapshot: s }: CoachRequest): Out {
  const running = runningPlan(s)
  const d = buildPlan(s, running ? { goal: running.goal, weeks: running.weeks, perWeek: running.perWeek, focus: running.focus } : {})
  if (!d) return { text: 'There is no plan yet, because your routine has no lifts in it.' }
  return { text: d.why.slice(0, 3).join(' '), links: [LOOK_LINK] }
}

export function onTrack(r: CoachRequest): Out {
  const s = r.snapshot, running = runningPlan(s)
  if (running) return status(s, running)
  const d = buildPlan(s)
  return {
    text: 'You don\'t have a plan running, so there\'s nothing to be on track with yet. I can build one from your log.',
    proposal: d && s.workouts.length > 0 ? planProposal(d, s) : null, links: d ? [LOOK_LINK] : [],
  }
}

export function nextLifts({ snapshot: s }: CoachRequest): Out {
  const day = s.routine.find((d) => d.id === s.nextDayId)
  if (!day) return { text: 'Your split has no days yet.', links: [{ label: 'Set up your split', href: '#/splits' }] }
  if (inLightWeek(s, s.now)) return { text: `${day.label} is next, and it's a light week. Same lifts, about 40% fewer sets and 10% less weight. It's filled in when you start.`, links: [{ label: 'Go to Train', href: '#/' }] }
  const p = runningPlan(s)
  const ts = p ? dayTargets(s, p, day.id) : day.rows.flatMap((row) => liftTarget(s, day.id, row) ?? [])
  if (ts.length === 0) return { text: `${day.label} is next, but it has no lifts yet.`, links: [{ label: 'Edit the day', href: `#/day/${day.id}` }] }
  const say = (x: LiftTarget) => `${s.exercises.get(x.exerciseId)!.name}: ${targetText(x)}${x.reps ? ` for ${x.reps} or more` : x.kind === 'reps' && x.to !== null ? ', one more rep' : ''}`
  return {
    text: `${day.label} is next. ${ts.slice(0, 4).map(say).join('. ')}.${ts.length > 4 ? ` Then ${plural(ts.length - 4, 'more lift')}.` : ''}${p ? ' It\'s all filled in when you start.' : ''}`,
    links: p ? [PLAN_LINK] : [{ label: 'Go to Train', href: '#/' }], chips: ['Why these weights?', ...(p ? [] : ['Make me a plan'])],
  }
}

export function whyWeight({ snapshot: s }: CoachRequest, lift: CoachExercise | null): Out {
  if (inLightWeek(s, s.now)) {
    return { text: 'You\'re in a light week, so I took about 10% off your weights and 40% off your sets. Tiredness fades faster than strength does, so you should come back able to push. Your normal weights return after it.', links: runningPlan(s) ? [PLAN_LINK] : [] }
  }
  if (lift) {
    const t = nextTarget(s, lift.id)
    return t ? { text: `${lift.name}, ${targetText(t)}. ${t.reason}`, links: [{ label: `See ${lift.name}`, href: `#/lift/${lift.id}` }] }
      : { text: `${lift.name} isn't in your routine, so I don't set a weight for it. It fills in from the last time you did it.` }
  }
  const day = s.routine.find((d) => d.id === s.nextDayId)
  const p = runningPlan(s)
  const ts = !day ? [] : p ? dayTargets(s, p, day.id) : day.rows.flatMap((row) => liftTarget(s, day.id, row) ?? [])
  const pick = [...ts.filter((t) => t.kind === 'down'), ...ts.filter((t) => t.kind === 'up'), ...ts.filter((t) => t.kind === 'hold'), ...ts.filter((t) => t.kind === 'reps')].slice(0, 2)
  if (pick.length === 0) return { text: 'Add reps first. When every set reaches the top of its range, the weight goes up. If you fall short twice, get stuck or have time off, it comes down about 10% and you build back.' }
  return { text: `For ${day!.label}: ${pick.map((t) => `${s.exercises.get(t.exerciseId)!.name}, ${targetText(t)}. ${t.reason}`).join(' ')}`, links: p ? [PLAN_LINK] : [] }
}

/** "When is my light week?" for someone on a plan. */
export function lightWeekPlan(s: CoachSnapshot): Out | null {
  const p = runningPlan(s)
  if (!p) return null
  const week = planWeek(p, s.now), next = p.light.find((w) => w > week)
  const c = planCheck(s, p)
  if (next === undefined) return null
  return {
    text: `Your plan has a light week in week ${next}, ${next - week === 1 ? 'which is next' : `${next - week} weeks from now`}, starting ${dayName(addDays(p.from, 7 * (next - 1)))}. If your log says you need it sooner or not at all, I'll offer to move it.`,
    links: [PLAN_LINK], proposal: c.proposal,
  }
}

/** "What do I lift in week 3?" Weights are set one workout at a time, so this says what the week is for. */
export function weekAhead({ snapshot: s, text }: CoachRequest): Out {
  const n = Number(/\bweek (\d{1,2})\b/i.exec(text)?.[1] ?? 0)
  const running = runningPlan(s)
  const p = running ?? buildPlan(s)?.plan
  if (!p) return { text: 'Your routine has no lifts yet, so there is no plan to look at.', links: [{ label: 'Set up your split', href: '#/splits' }] }
  const w = weekPlans(p, (id) => s.exercises.get(id)?.name ?? 'a lift')[n - 1]
  if (!w) return { text: `${running ? 'Your plan' : 'The plan I would build'} has ${p.weeks} weeks.`, links: [running ? PLAN_LINK : LOOK_LINK] }
  return {
    text: `${running ? '' : 'You have no plan running, but this is what I\'d do. '}Week ${n}: ${w.title.charAt(0).toLowerCase()}${w.title.slice(1)}. ${w.detail} I set exact weights one workout at a time, from what you did last, because guessing them weeks ahead would be wrong by then.`,
    links: [running ? PLAN_LINK : LOOK_LINK], chips: ['What do I lift next?'],
  }
}

/** When does the weight go up? The rule, then where this lift stands. */
export function whenUp(r: CoachRequest, lift: CoachExercise | null): Out {
  const rule = 'Add weight when every working set reaches the top of its rep range. Until then, add a rep.'
  const t = lift && nextTarget(r.snapshot, lift.id)
  return t ? { text: `${rule} ${lift!.name}: ${t.reason}` } : { text: rule, chips: ['What am I ready to go up on?', 'What do I lift next?'] }
}

/** "How long until I bench 225?" Uses this lift's own recent pace, as a range, and says when it can't tell. */
export function liftGoal({ snapshot: s, text }: CoachRequest, lift: CoachExercise): Out | null {
  const g = goalWeight(text.toLowerCase())
  if (!g) return null
  const unit = g.unit ?? s.profile.unit
  const goal = epley(convert(g.weight, unit, s.profile.unit), g.reps)
  const name = lift.name, link = [{ label: `See ${name}`, href: `#/lift/${lift.id}` }]
  const what = `${fmtWeight(g.weight)} ${unit}${g.reps > 1 ? ` for ${g.reps}` : ''}`
  const pts = liftPoints(s, lift.id, s.now)
  const recent = pts.filter((p) => p.date > s.now - 84 * DAY_MS)
  if (recent.length < 4 || recent.at(-1)!.date - recent[0].date < 21 * DAY_MS) {
    return { text: `I can't put a date on ${what} yet. I need at least four sessions of ${name} over three weeks to see your pace. Keep adding reps, then weight, and ask me again.`, links: link }
  }
  const now = Math.max(...recent.slice(-4).map((p) => p.e1rm))
  const best = Math.round(now)
  if (now >= goal) return { text: `You may already be there. Your recent sets work out to a one-rep max of about ${best} ${s.profile.unit}. Warm up well, use a spotter or safety bars, and try ${what} on a day you feel fresh.`, links: link }
  // Least-squares slope in weeks. Gains slow down, so plan on half the recent pace at worst and never more than 1.5% a week.
  const xs = recent.map((p) => p.date / (7 * DAY_MS)), mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = recent.reduce((a, p) => a + p.e1rm, 0) / recent.length
  const slope = recent.reduce((a, p, i) => a + (xs[i] - mx) * (p.e1rm - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0)
  const pace = Math.min(slope, now * 0.015)
  const gap = `Your recent sets work out to a one-rep max of about ${best} ${s.profile.unit}, so ${what} is about ${Math.round((goal / now - 1) * 100)}% away.`
  const draft = runningPlan(s) ? null : buildPlan(s, { goal: 'strength' })
  const offer = draft ? { proposal: planProposal(draft, s), links: [...link, LOOK_LINK] } : { links: link }
  if (pace < now * 0.001) return { text: `${gap} ${name} isn't moving right now, so I won't guess a date. Getting it moving again comes first.${draft ? ' A strength plan would help.' : ''}`, ...offer }
  const fast = Math.ceil((goal - now) / pace), slow = Math.ceil((goal - now) / (pace / 2))
  if (fast > 40) return { text: `${gap} At your current pace that is most of a year or more. Aim for ${fmtWeight(Math.round((now * 1.05) / s.steps[s.profile.unit]) * s.steps[s.profile.unit])} ${s.profile.unit} first.`, ...offer }
  return { text: `${gap} At your recent pace that takes roughly ${fast} to ${slow} weeks. It's an estimate: gains slow down as you get stronger, and missed weeks push it back.`, ...offer }
}

/** Coming back after days off, being ill or travelling. */
export function timeOff({ snapshot: s, text }: CoachRequest): Out {
  const last = s.workouts.at(-1)
  const away = last ? Math.floor((s.now - last.date) / DAY_MS) : 0
  const ill = /\b(sick|ill|flu|covid|fever|cold)\b/i.test(text)
  const ahead = /\b(going|will be|next week|upcoming|about to|travel\w* (next|soon))\b/i.test(text)
  const well = ill ? 'Wait until the fever is gone and you feel normal for a day, then make the first workout easy. If you had chest symptoms or still feel off, ask a doctor first. ' : ''
  if (ahead) return { text: 'A week off won\'t cost you muscle or strength. Train normally until you go, do some push ups, squats and walking if you feel like it, and pick up where you left off.' }
  const p = runningPlan(s)
  const day = s.routine.find((d) => d.id === s.nextDayId)
  const core = away >= 28 ? `It's been ${away} days, so start about 20% lighter and give yourself two weeks to build back.`
    : away >= 14 ? `It's been ${away} days, so start about 10% lighter. You should be back to normal within a week or two.`
      : `${last ? `Your last workout was ${away <= 1 ? 'in the last day or so' : `${away} days ago`}, so y` : 'Y'}ou've lost nothing worth worrying about. Strength holds for a few weeks without training. Use your normal weights.`
  return {
    text: `${well}${core} Don't make up the missed workouts.${day ? ` ${day.label} is next.` : ''}${p && away >= 14 ? ' Your plan fills in the lighter weights for you.' : ''}`,
    links: [{ label: 'Go to Train', href: '#/' }], chips: p ? ['Am I on track?'] : ['Make me a plan'],
  }
}

/** Is the routine any good? Sets and days per muscle at the pace they really train. */
export function reviewRoutine({ snapshot: s }: CoachRequest): Out {
  const main: Muscle[] = ['chest', 'lats', 'upper_back', 'quads', 'hamstrings', 'glutes', 'side_delts', 'biceps', 'triceps']
  if (!s.routine.some((d) => d.rows.length > 0)) return { text: 'Your routine has no lifts yet, so there\'s nothing to judge.', links: [{ label: 'Set up your split', href: '#/splits' }] }
  const { days } = realisticDays(s)
  const vol = routineVolume(s, days)
  const low = main.map((m) => ({ m, n: round1(vol.get(m) ?? 0) })).filter((x) => x.n < WEEKLY_SETS_GOAL - 1).sort((a, b) => a.n - b.n)
  const enough = main.length - low.length
  const once = main.filter((m) => { const n = timesAWeek(s, m, days); return n > 0 && n < 1.5 }).length
  const parts = [`At ${plural(days, 'workout')} a week, your routine gives ${enough} of ${main.length} main muscles about ${WEEKLY_SETS_GOAL} or more hard sets.`]
  if (low.length > 0) parts.push(`Lowest: ${listWords(low.slice(0, 3).map((x) => `${muscleName(x.m)} (${x.n})`))}.`)
  if (once >= 5) parts.push(`Most muscles get trained about once a week. Twice works better, so ${days <= 3 ? 'a full-body split' : 'an upper and lower split'} would suit you more.`)
  else if (low.length === 0) parts.push('It covers what it should. Now it\'s about showing up and adding reps.')
  const draft = runningPlan(s) ? null : buildPlan(s, { focus: low.slice(0, 2).map((x) => x.m) })
  return { text: parts.join(' '), proposal: draft && low.length > 0 && s.workouts.length > 0 ? planProposal(draft, s) : null, links: draft && low.length > 0 ? [LOOK_LINK] : [{ label: 'Edit your split', href: '#/splits' }] }
}

/** One line on the plan for the AI's facts. */
export function planFacts(s: CoachSnapshot): string[] {
  const p = runningPlan(s)
  if (!p) return []
  const c = planCheck(s, p)
  const week = weekPlans(p, (id) => s.exercises.get(id)?.name ?? '?')[planWeek(p, s.now) - 1]
  const out = [`Plan they accepted: ${p.weeks} weeks, goal ${PLAN_GOALS[p.goal].toLowerCase()}, ${p.perWeek} workouts a week, now in week ${c.week} (${week.title}: ${week.detail}), ends ${dayName(addDays(p.until, -1))}. Light weeks: ${p.light.join(', ') || 'none'}. Workouts done in the weeks before this one: ${c.done} of ${c.planned}; this week: ${c.thisWeek}.`]
  const day = s.routine.find((d) => d.id === s.nextDayId)
  if (day && !inLightWeek(s, s.now)) {
    out.push(`Plan for the next workout, ${day.label}: ${dayTargets(s, p, day.id).slice(0, 7).map((t) => `${s.exercises.get(t.exerciseId)!.name} ${targetText(t)} (${t.reason})`).join('; ')}`)
  }
  return out
}
