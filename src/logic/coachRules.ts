// The built-in coach: answers common questions from the log with plain rules. Works offline.
import { fmtWeight, plural } from '../format'
import type { ChangeProposal } from '../db/types'
import { MUSCLE_LABELS, MUSCLES, type Muscle } from '../db/muscles'
import {
  DAY_MS, isMinor, knownAdult, lastFullWeek, listWords, round1, type CoachExercise, type CoachSnapshot,
} from './coachData'
import {
  attendance, fatigueSigns, lighterProposal, lightWeekProposal, loadIncreases, lowMuscles, moreVolumeProposal,
  muscleName, recentFeels, swapProposal, WEEKLY_SETS_GOAL,
} from './coachChanges'
import type { CoachEngine, CoachReply, CoachRequest } from './coachEngine'
import { liftGoal, lightWeekPlan, nextLifts, nextTarget, onTrack, planAnswer, reviewRoutine, targetText, timeOff, weekAhead, whenUp, whyPlan, whyWeight } from './coachPlanChat'
import { CAREFUL_TEXT, foodCheck } from './coachFood'
import { brag, bulkOrCut, findTerm, joke, roast, termReply, type Term } from './coachKnowledge'
import { askedPrivate, notice } from './coachMemory'
import { allowed, findNotes, levelOf, noteFor, noteText, sourceLink, tokens } from './coachScience'
import { PAIN_AREAS, type Note } from './science'
import { hash, withVoice } from './coachVoice'
import { runningPlan } from './coachPlan'
import { alternatives, comparableSessions, lastSessionFor, liftPoints, muscleWeeks, stall, workingSets, workoutsPerWeek } from './coachLifts'
import { localDay, nutritionRead, weightTrend, weekSummary } from './coachWeek'
import { fatigueAt, hoursUntilRecovered, recoveryPct } from './muscleStats'
import { convert } from './progress'
import { daysAgoLabel } from './week'
import { weekStart } from './volume'

type Out = Partial<CoachReply> & { text: string }

// ---- Finding what the message is about ----

const ALIASES: [RegExp, string][] = [
  [/\bohp\b|\bmilitary press\b/g, 'overhead press'], [/\brdls?\b/g, 'romanian deadlift'], [/\bpull ?downs?\b/g, 'pulldown'],
  [/\bbench(ing|ed)\b/g, 'bench press'], [/\bbench\b(?! press)/g, 'bench press'], [/\bsquats\b|\bsquatt(ing|ed)\b/g, 'squat'],
  [/\bdeadlifts\b|\bdeadlift(ing|ed)\b/g, 'deadlift'], [/\bpull ?-?ups?\b/g, 'pull up'], [/\bchin ?-?ups?\b/g, 'chin up'],
  [/\bpush ?-?ups?\b/g, 'push up'], [/\bdb\b/g, 'dumbbell'], [/\bbb\b/g, 'barbell'], [/\blat raises?\b/g, 'lateral raise'],
  [/\bcurls\b/g, 'curl'], [/\brows\b/g, 'row'], [/\bdips\b/g, 'dip'], [/\blunges\b/g, 'lunge'], [/\bbiceps curl\b/g, 'bicep curl'],
  [/\braises\b/g, 'raise'], [/\bflys\b|\bflies\b|\bflyes\b/g, 'fly'], [/\bshrugs\b/g, 'shrug'], [/\bpush ?downs?\b/g, 'pushdown'], [/\bextensions\b/g, 'extension'], [/\bpresses\b/g, 'press'], [/\bskull ?crushers?\b/g, 'skullcrusher'],
]
/** Words that say which version of a lift, not which lift. */
const DETAIL = new Set(['barbell', 'dumbbell', 'machine', 'cable', 'smith', 'seated', 'standing', 'lying', 'single', 'arm', 'leg', 'wide', 'close',
  'grip', 'neutral', 'weighted', 'assisted', 'the', 'of', 'and', 'with', 'v', 'bar', 'rope', 'straight', 'low', 'high', 'plate', 'loaded', 'down', 'bent', 'over'])
/** Movements people name on their own ("rows", "curls"): taken to mean the one they do most. */
const MOVES = new Set(['row', 'curl', 'press', 'squat', 'deadlift', 'pulldown', 'pushdown', 'raise', 'extension', 'fly', 'lunge', 'dip', 'thrust', 'shrug', 'crunch'])
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean)

/** The lift named in a message. Prefers the closest name, then the one trained most. */
export function findLift(text: string, s: CoachSnapshot): CoachExercise | null {
  let t = ` ${text.toLowerCase().replace(/[^a-z0-9 -]+/g, ' ')} `
  for (const [from, to] of ALIASES) t = t.replace(from, to)
  const said = new Set(words(t))
  const inRoutine = new Set(s.routine.flatMap((d) => d.rows.map((r) => r.exerciseId)))
  let best: CoachExercise | null = null, bestScore = 0
  for (const e of s.exercises.values()) {
    const all = words(e.name)
    const core = all.filter((w) => !DETAIL.has(w))
    if (core.length === 0 || !core.every((w) => said.has(w))) continue
    const detail = all.filter((w) => DETAIL.has(w))
    const score = 100 * core.length + 80 * detail.filter((w) => said.has(w)).length - detail.filter((w) => !said.has(w)).length
      + Math.min(30, s.sessions.get(e.id)?.length ?? 0) + (inRoutine.has(e.id) ? 10 : 0)
      - (s.sessions.has(e.id) ? 0 : 30)
    if (score > bestScore) { best = e; bestScore = score }
  }
  if (best) return best
  const times = (e: CoachExercise) => s.sessions.get(e.id)?.length ?? 0
  return [...s.exercises.values()]
    .filter((e) => (times(e) > 0 || inRoutine.has(e.id)) && words(e.name).some((w) => MOVES.has(w) && said.has(w)))
    .sort((a, b) => times(b) - times(a))[0] ?? null
}

const MUSCLE_WORDS: [RegExp, Muscle[]][] = [
  [/\blower back\b/, ['lower_back']], [/\bupper back\b/, ['upper_back']], [/\blats?\b/, ['lats']], [/\btraps?\b/, ['traps']],
  [/\bback\b/, ['lats', 'upper_back']], [/\b(chest|pecs?)\b/, ['chest']],
  [/\bside delts?\b/, ['side_delts']], [/\brear delts?\b/, ['rear_delts']], [/\bfront delts?\b/, ['front_delts']],
  [/\b(shoulders?|delts?)\b/, ['front_delts', 'side_delts', 'rear_delts']], [/\bbiceps?\b/, ['biceps']], [/\btriceps?\b/, ['triceps']],
  [/\barms?\b/, ['biceps', 'triceps']], [/\bforearms?\b/, ['forearms']], [/\bobliques?\b/, ['obliques']], [/\b(abs?|core|stomach)\b/, ['abs']],
  [/\bquads?\b/, ['quads']], [/\b(hamstrings?|hammies)\b/, ['hamstrings']], [/\bglutes?\b/, ['glutes']], [/\b(calf|calves)\b/, ['calves']],
  [/\blegs?\b/, ['quads', 'hamstrings', 'glutes', 'calves']],
]
export function findMuscles(text: string): Muscle[] {
  return MUSCLE_WORDS.find(([re]) => re.test(text.toLowerCase()))?.[1] ?? []
}

// ---- Shared pieces ----

const WEEK_LINK = { label: 'Open weekly summary', href: '#/coach/week' }
const CHECKIN = 'Fill in the quick check-in after your next workout and I can be more specific.'
const setText = (w: number | null, unit: string, reps: number | null) => (w === null ? plural(reps ?? 0, 'rep') : `${fmtWeight(w)} ${unit} × ${reps ?? 0}`)

function recovery(s: CoachSnapshot, m: Muscle) {
  const loads = new Map<number, { date: number; load: number }>()
  for (const [id, sessions] of s.sessions) {
    const e = s.exercises.get(id)
    if (!e || e.isCardio) continue
    const share = e.primary === m ? 1 : e.secondary.includes(m) ? s.secondaryWeight : 0
    if (share === 0) continue
    for (const x of sessions) {
      if (x.date < s.now - 8 * DAY_MS) continue
      const cur = loads.get(x.workoutId) ?? { date: x.date, load: 0 }
      cur.load += workingSets(x).length * share
      loads.set(x.workoutId, cur)
    }
  }
  const list = [...loads.values()]
  return { pct: recoveryPct(fatigueAt(list, s.now)), hours: hoursUntilRecovered(list, s.now) }
}
const readyIn = (h: number) => (h <= 36 ? 'by tomorrow' : `in about ${Math.round(h / 24)} days`)

function proteinRange(s: CoachSnapshot): string | null {
  const w = s.bodyweights.at(-1)
  if (!w) return null
  const kg = convert(w.weight, w.unit, 'kg')
  return `${Math.round((kg * 1.6) / 5) * 5}–${Math.round((kg * 2.2) / 5) * 5} g`
}

/** What often feels better for the sore body part, if they named one. */
function painArea(text: string): string {
  const a = PAIN_AREAS.find((x) => x.test.test(text.toLowerCase()))
  return a ? ` ${a.text}` : ''
}

// ---- Answers ----

const TARGETS_LINK = { label: 'Open food targets', href: '#/food/targets' }
type Handler = (r: CoachRequest, lift: CoachExercise | null, muscles: Muscle[]) => Out
const HANDLERS = {
  hello: ({ snapshot: s }) => ({
    text: s.workouts.length === 0
      ? "I'm SHEA, your coach. Nothing in your log yet, which means nobody's better than you and nobody's worse. Do one workout and I'll have real numbers to talk about. Until then, ask me anything about training."
      : `${s.profile.name && s.profile.name !== 'Me' ? `${s.profile.name}! ` : 'There you are. '}${plural(s.workouts.length, 'workout')} in the book. What are we working on?`,
    chips: ['What should I do today?', 'How was my week?', 'What am I ready to go up on?'],
  }),
  thanks: () => ({ text: 'That\'s the job. Now go do yours.' }),
  help: () => ({
    text: 'I read your log. Ask me for a plan, what to train today, whether a lift is moving, what weight to use, if a muscle gets enough work, how recovered you are, what some gym word means, or what to swap when something hurts or a machine is taken. I also cover sleep, protein, rest times and light weeks.',
    chips: ['Make me a plan', 'What should I do today?', "How's my bench?"],
  }),

  plan: (r, _lift, muscles) => planAnswer(r, muscles),
  plan_why: (r) => whyPlan(r),
  on_track: (r) => onTrack(r),
  next_lifts: (r) => nextLifts(r),
  weight_why: (r, lift) => whyWeight(r, lift),
  week_n: (r) => weekAhead(r),
  when_up: (r, lift) => whenUp(r, lift),
  time_off: (r) => timeOff(r),
  routine_check: (r) => reviewRoutine(r),
  goal_lift: (r, lift): Out => (lift && liftGoal(r, lift)) || HANDLERS.progress(r, lift),

  bulk_or_cut: ({ snapshot: s }) => bulkOrCut(s),
  brag: ({ snapshot: s, text }, lift) => brag(s, text.toLowerCase(), lift),
  my_max: ({ snapshot: s }, lift) => {
    const best = (id: number) => { const p = liftPoints(s, id).filter((x) => x.date > s.now - 84 * DAY_MS); return p.length > 0 ? Math.max(...p.map((x) => x.e1rm)) : null }
    const say = (n: number) => `about ${Math.round(n)} ${s.profile.unit}`
    if (lift) {
      const b = best(lift.id)
      return b === null ? { text: `I need a weighted set of ${lift.name} from the last 12 weeks to estimate your max.` }
        : { text: `Your sets put your ${lift.name} max at ${say(b)}. That's an estimate, so don't load it cold. Nobody needs a hero on a Tuesday.`, links: [{ label: `See ${lift.name}`, href: `#/lift/${lift.id}` }] }
    }
    const top = [...s.sessions.keys()].flatMap((id) => { const b = best(id), e = s.exercises.get(id); return b !== null && e?.equipment === 'barbell' && e.secondary.length > 0 ? [{ e, b }] : [] }).sort((a, b) => b.b - a.b).slice(0, 3)
    return top.length === 0 ? { text: 'Log a few weighted sets on a barbell lift and I can estimate your max.' }
      : { text: `Going by your sets, your estimated maxes are ${listWords(top.map((x) => `${x.e.name} ${say(x.b)}`))}. They're estimates, so treat them as a guide.` }
  },
  roast: ({ snapshot: s }) => roast(s),
  joke: ({ text, history }) => joke(hash(text) + history.length),

  today: ({ snapshot: s }) => {
    const day = s.routine.find((d) => d.id === s.nextDayId)
    if (!day) return { text: "Your split has no days yet, so I can't pick one.", links: [{ label: 'Set up your split', href: '#/splits' }] }
    const last = s.workouts.at(-1)
    const muscles = [...new Set(day.rows.flatMap((r) => s.exercises.get(r.exerciseId)?.primary || []))] as Muscle[]
    const tired = muscles.map((m) => ({ m, ...recovery(s, m) })).filter((x) => x.pct < 50)
    const up = loadIncreases(s).filter((p) => p.change.kind === 'load' && p.change.dayId === day.id)
    const parts = [`${day.label} is next.${last ? ` Your last workout was ${daysAgoLabel(last.date, s.now)}.` : ''}`]
    if (last && daysAgoLabel(last.date, s.now) === 'today') parts.push('You already trained today, so tomorrow is fine.')
    else if (tired.length > 0 && tired.length >= muscles.length / 2) {
      parts.push(`${cap(listWords(tired.slice(0, 3).map((x) => muscleName(x.m))))} ${tired.length === 1 && !tired[0].m.endsWith('s') ? 'is' : 'are'} still under half recovered, so a rest day or lighter cardio makes sense.`)
    } else parts.push(tired.length > 0 ? `Go easier on ${listWords(tired.map((x) => muscleName(x.m)))}. The rest is ready.` : 'The muscles it hits are ready.')
    if (up.length > 0) parts.push(`You've earned more weight on ${listWords(up.slice(0, 2).map((p) => s.exercises.get((p.change as { exerciseId: number }).exerciseId)!.name))}.`)
    return { text: parts.join(' '), links: [{ label: 'Go to Train', href: '#/' }], proposal: up[0] ?? null, chips: ['What if I only have 30 minutes?', 'Am I recovered?'] }
  },

  short_time: ({ snapshot: s }) => {
    const day = s.routine.find((d) => d.id === s.nextDayId)
    const names = day?.rows.slice(0, 3).flatMap((r) => s.exercises.get(r.exerciseId)?.name ?? []) ?? []
    return { text: names.length > 0
      ? `Do the first three lifts of ${day!.label}: ${listWords(names)}. Keep your normal weights, do 2 hard sets each, and skip the rest. That keeps most of the benefit.`
      : 'Pick one push, one pull and one leg lift, and do 2 hard sets of each. That covers most of your body in half an hour.' }
  },

  ready_up: ({ snapshot: s }) => {
    const ups = loadIncreases(s)
    if (ups.length === 0) return { text: 'Nothing yet. A lift goes up when every working set reaches the top of its rep range. Keep the weights where they are and chase reps.' }
    const names = ups.map((p) => {
      const c = p.change as { exerciseId: number; to: number; unit: string }
      return `${s.exercises.get(c.exerciseId)!.name} (${fmtWeight(c.to)} ${c.unit})`
    })
    return { text: `${ups.length === 1 ? 'One lift has' : `${ups.length} lifts have`} hit the top of the rep range: ${listWords(names.slice(0, 4))}. Here is the first.`, proposal: ups[0] }
  },

  weight: ({ snapshot: s }, lift) => {
    if (!lift) return { text: 'Which lift? For a new one, start with a weight you could lift about 12 times, do 8 to 10, and adjust from there.' }
    const slot = s.routine.flatMap((d) => d.rows.filter((r) => r.exerciseId === lift.id).map((row) => ({ d, row })))
    const last = lastSessionFor(s, lift.id, slot.find((x) => x.d.id === s.nextDayId)?.d.id ?? slot[0]?.d.id ?? null)
    if (!last) return { text: `You haven't logged ${lift.name} yet. Start with a weight you could lift about 12 times, do 8 to 10, and add a little next time if it felt easy.` }
    const up = loadIncreases(s).find((p) => 'exerciseId' in p.change && p.change.exerciseId === lift.id)
    const did = workingSets(last).map((x) => setText(x.weight, x.unit, x.reps)).join(', ')
    if (up) return { text: `Last time on ${lift.name} you did ${did}. That is the top of your range, so go up.`, proposal: up }
    const row = slot[0]?.row
    return { text: `Last time on ${lift.name} you did ${did || 'no working sets'}. ${recentFeels(s).get(lift.id)?.[0] === 'pain'
      ? 'You marked it as painful, so go 10–20% lighter and stop if it still hurts.'
      : `Use the same weight and try to add a rep${row ? `, up to ${row.repMax} on every set` : ''}. Then the weight goes up.`}` }
  },

  progress: ({ snapshot: s }, lift): Out => {
    if (!lift) {
      const sum = weekSummary(s, lastFullWeek(s.now))
      const strength = sum.sections.find((x) => x.id === 'strength')?.points.map((p) => p.text).join(' ')
      return { text: strength ? `Last week: ${strength}` : 'Name a lift and I can tell you how it is moving. I need a few sessions of it to compare.', links: [WEEK_LINK] }
    }
    const link = [{ label: `See ${lift.name}`, href: `#/lift/${lift.id}` }]
    const sessions = s.sessions.get(lift.id) ?? []
    if (sessions.length === 0) return { text: `There's no ${lift.name} in your log yet.` }
    if (lift.equipment === 'cable' && comparableSessions(lift, sessions).length === 0) {
      return { text: `Cable stacks differ between machines, so I can't fairly compare ${lift.name} by weight. Tap "Tag machine" when you log it and I can track it on that machine.`, links: link }
    }
    const pts = liftPoints(s, lift.id)
    if (pts.length < 3) return { text: `You've logged ${lift.name} ${plural(sessions.length, 'time')}${pts.length > 0 ? `. Best set so far: ${setText(pts.reduce((a, b) => (b.e1rm > a.e1rm ? b : a)).weight, pts[0].unit, pts.reduce((a, b) => (b.e1rm > a.e1rm ? b : a)).reps)}` : ''}. I need about three weighted sessions before a trend means anything.`, links: link }
    const st = stall(pts, s.now)
    const recent = pts.filter((p) => p.date > s.now - 56 * DAY_MS)
    const best = pts.reduce((a, b) => (b.e1rm > a.e1rm ? b : a))
    const bestText = `Your best is ${setText(best.weight, best.unit, best.reps)}, ${daysAgoLabel(best.date, s.now)}.`
    if (st) {
      return {
        text: `${lift.name} is stuck. ${bestText} It hasn't been beaten in ${plural(st.sessions, 'session')}.`, links: link,
        proposal: lighterProposal(s, lift.id, 0.9, `No new best in ${st.sessions} sessions. Drop about 10%, hit every rep cleanly, then build back past it.`),
      }
    }
    if (recent.length < 2) return { text: `${bestText} You haven't done it enough in the last 8 weeks to call a trend.`, links: link }
    const change = Math.round((recent[recent.length - 1].e1rm / recent[0].e1rm - 1) * 100)
    return { text: `${lift.name} is ${change > 1 ? `up about ${change}%` : change < -1 ? `down about ${-change}%` : 'holding steady'} over ${plural(recent.length, 'session')} in the last 8 weeks, going by estimated one-rep max. ${bestText}`, links: link, chips: [`What weight for ${lift.name}?`] }
  },

  stuck: (r, lift): Out => {
    if (lift) return HANDLERS.progress(r, lift)
    const s = r.snapshot
    const stuck = [...s.sessions.keys()].flatMap((id) => { const st = stall(liftPoints(s, id), s.now); return st ? [{ id, st }] : [] })
      .sort((a, b) => b.st.weeks - a.st.weeks)
    if (stuck.length === 0) return { text: "I don't see a stalled lift in your log. Which one feels stuck? Often it's sleep, food or missed sessions before it's the program." }
    const { id, st } = stuck[0]
    return {
      text: `${listWords(stuck.slice(0, 3).map((x) => s.exercises.get(x.id)!.name))} ${stuck.length === 1 ? "hasn't" : "haven't"} hit a new best in at least three sessions. Start with one.`,
      proposal: lighterProposal(s, id, 0.9, `No new best in ${st.sessions} sessions. Drop about 10%, hit every rep cleanly, then build back past it.`),
    }
  },

  swap: ({ snapshot: s, text }, lift) => {
    if (!lift) return { text: 'Which lift do you want to replace? Name it and I will find one that trains the same muscle.' }
    const day = s.routine.find((d) => d.rows.some((r) => r.exerciseId === lift.id))
    const alts = alternatives(s, lift.id, new Set(day?.rows.map((r) => r.exerciseId))).slice(0, 3)
    if (alts.length === 0) return { text: `I don't have a good match for ${lift.name}. You can pick one yourself with Swap during a workout.` }
    const today = /\b(busy|taken|packed|today|now|right now|broken)\b/i.test(text)
    return {
      text: `Instead of ${lift.name}, try ${listWords(alts.map((a) => a.name))}. They train the same main muscle.${today ? ' For today only, tap Swap on the lift in your workout.' : ' To make it permanent, use the card below.'}`,
      proposal: today ? null : swapProposal(s, lift.id, `You asked for a replacement. It trains your ${muscleName(lift.primary)} too.`),
    }
  },

  pain: ({ snapshot: s, text }, lift) => ({
    text: `Sorry to hear that. Don't push through pain. ${lift
      ? `Leave ${lift.name} out until it feels normal, and only do versions that don't hurt.`
      : 'Skip any lift that brings it on, and keep training what feels fine.'}${painArea(text)} If it is sharp, lasts more than a week or two, or bothers you at rest, see a doctor or physical therapist. I can't diagnose it from here.`,
    proposal: lift ? swapProposal(s, lift.id, `You said ${lift.name} hurts. This trains the same muscle a different way. If it hurts too, stop.`) : null,
    chips: lift ? [] : ['Bench hurts', 'Squats hurt'],
  }),

  light_week: ({ snapshot: s, text }) => {
    const planned = /\b(when|next|until|how (long|many)|planned)\b/i.test(text) ? lightWeekPlan(s) : null
    if (planned) return planned
    const active = s.lightWeeks.find((w) => s.now >= w.from && s.now < w.to)
    if (active) return { text: `You're in a light week now, until ${new Date(active.to).toLocaleDateString(undefined, { weekday: 'long' })}. Leave reps in the tank and let it work.` }
    const signs = [...new Set([...fatigueSigns(s, weekStart(s.now)), ...fatigueSigns(s, lastFullWeek(s.now))])]
    return signs.length > 0
      ? { text: `A light week looks reasonable. I see ${listWords(signs)}.`, proposal: lightWeekProposal(`I saw ${listWords(signs)}. For 7 days, workouts fill in with about 40% fewer sets and 10% less weight. Then your normal numbers come back.`) }
      : { text: `Your log doesn't show clear signs that you need one, but how you feel counts too. If you're run down, take it. ${s.reviews.length < 2 ? CHECKIN : ''}`.trim(), proposal: lightWeekProposal('You asked about it. For 7 days, workouts fill in with about 40% fewer sets and 10% less weight. Then your normal numbers come back.') }
  },

  recovered: ({ snapshot: s }, _lift, muscles) => {
    const list = (muscles.length > 0 ? muscles : [...MUSCLES]).map((m) => ({ m, ...recovery(s, m) })).sort((a, b) => a.pct - b.pct)
    const tired = list.filter((x) => x.pct < 90)
    const link = [{ label: 'Open muscle map', href: '#/progress' }]
    if (tired.length === 0) return { text: `${muscles.length > 0 ? `Your ${listWords(muscles.map(muscleName))} should be` : 'Everything should be'} recovered, going by the sets you logged. Mild soreness is fine to train through. Sharp pain isn't.`, links: link }
    return { text: `Going by your sets: ${listWords(tired.slice(0, 3).map((x) => `${muscleName(x.m)} ${x.pct}% (ready ${readyIn(x.hours)})`))}. It's an estimate, so trust how you feel over the number.`, links: link }
  },

  volume: ({ snapshot: s }, _lift, muscles) => {
    const week = lastFullWeek(s.now)
    const weeks = muscleWeeks(s, week, 4)
    if (workoutsPerWeek(s, week, 4).filter((n) => n > 0).length < 2) return { text: `About ${WEEKLY_SETS_GOAL} hard sets per muscle a week, over two or more days, is a good target for growth. I need a couple of weeks of workouts before I can say how yours compares.` }
    const att = attendance(s, week), short = att?.short ?? false
    const shortText = `That's low mostly because you averaged ${plural(att?.average ?? 0, 'workout')} a week. Getting to the gym more often fixes it better than adding sets.`
    const avg = (m: Muscle) => round1((weeks.get(m) ?? [0]).reduce((a, b) => a + b, 0) / 4)
    if (muscles.length > 0) {
      const rows = muscles.map((m) => ({ m, n: avg(m) }))
      const low = rows.filter((x) => x.n < WEEKLY_SETS_GOAL - 1).sort((a, b) => a.n - b.n)[0]
      return {
        text: `Average hard sets a week over the last 4 full weeks: ${listWords(rows.map((x) => `${muscleName(x.m)} ${x.n}`))}. ${low && short ? shortText : low ? `About ${WEEKLY_SETS_GOAL} is a good target for growth, so there's room to add.` : `That is around or above the ${WEEKLY_SETS_GOAL} that suit growth, so more isn't the priority.`}`,
        proposal: low && !short ? moreVolumeProposal(s, low.m, low.n) : null, links: [{ label: 'See weekly volume', href: '#/progress' }],
      }
    }
    const low = lowMuscles(s, week)
    return low.length === 0
      ? { text: `Your main muscles average close to ${WEEKLY_SETS_GOAL} hard sets a week or more. That is a solid amount for growth.` }
      : { text: `Lowest over the last 4 full weeks: ${listWords(low.slice(0, 3).map((l) => `${muscleName(l.muscle)} at ${l.average}`))} hard sets a week. ${short ? shortText : `About ${WEEKLY_SETS_GOAL} is a good target.`}`, proposal: short ? null : moreVolumeProposal(s, low[0].muscle, low[0].average) }
  },

  consistency: ({ snapshot: s }) => {
    const counts = workoutsPerWeek(s, lastFullWeek(s.now), 4)
    const now = workoutsPerWeek(s, weekStart(s.now), 1)[0]
    const att = attendance(s, lastFullWeek(s.now))
    return { text: `${plural(now, 'workout')} so far this week. The 4 weeks before were ${listWords(counts.map(String))}. ${att?.short
      ? 'Showing up more often would do more than any change to the program. Put your next two workouts in your calendar.'
      : 'Missing one day is no problem. Your rotation just picks up where you left it.'}` }
  },

  week: ({ snapshot: s }) => {
    const sum = weekSummary(s, lastFullWeek(s.now))
    const first = [...sum.sections.flatMap((x) => x.points).filter((p) => p.tone !== 'info').map((p) => p.text), ...sum.focus].slice(0, 2)
    return { text: `Last week: ${sum.headline.charAt(0).toLowerCase()}${sum.headline.slice(1)} ${first.join(' ')}`.trim(), links: [WEEK_LINK], chips: ['What should I change?'] }
  },

  focus: ({ snapshot: s }) => {
    if (s.workouts.length === 0) return { text: 'Log your first workout and I can tell you what to focus on. For now: show up, learn the lifts, and leave a rep or two in the tank.', chips: ['What should I do today?'] }
    const sum = weekSummary(s, lastFullWeek(s.now))
    const watch = sum.sections.flatMap((x) => x.points).filter((p) => p.tone === 'heads-up').map((p) => p.text)
    const items = (sum.focus.length > 0 ? sum.focus : watch).slice(0, 3)
    if (items.length === 0) return { text: 'Nothing needs fixing from last week. Keep the same plan and try to beat last time on your main lifts.', links: [WEEK_LINK], chips: ['What am I ready to go up on?'] }
    const list = items.length === 1 ? items[0] : items.map((t, i) => `${i + 1}. ${t}`).join(' ')
    return { text: `${items.length === 1 ? 'One thing this week:' : `${items.length} things this week:`} ${list}`, links: [WEEK_LINK], chips: ['What should I do today?', 'What should I change?'] }
  },

  change: ({ snapshot: s }) => ({ text: s.workouts.length < 3
    ? 'Nothing yet. Follow your routine for two weeks so there is something to judge.'
    : 'Your weekly summary has up to three changes, each with its reason. You decide which ones to take.', links: s.workouts.length < 3 ? [] : [WEEK_LINK] }),

  sleep: ({ snapshot: s }) => {
    const r = s.reviews.filter((x) => x.sleep !== null && x.started_at > s.now - 21 * DAY_MS)
    const short = r.filter((x) => x.sleep === 'lt5' || x.sleep === '5-6').length
    return { text: `Aim for 7 or more hours. ${r.length < 2 ? CHECKIN : short >= 2 ? `You were under 7 before ${short} of your last ${r.length} workouts, so this is worth fixing first. A set bedtime helps most.` : `You had that before ${r.length - short} of your last ${r.length} workouts. Keep it up.`}` }
  },

  protein: ({ snapshot: s }) => {
    const range = proteinRange(s)
    const n = nutritionRead(s, localDay(s.now - 7 * DAY_MS), localDay(s.now))
    return { text: `For building muscle, aim for roughly 1.6–2.2 g per kg of bodyweight a day.${range ? ` For you that's about ${range}.` : ' Log your bodyweight and I can work out your number.'}${n ? ` You averaged ${n.protein} g over ${n.days} logged days this past week.` : ''} Three or four meals with a good protein source gets most people there. If you have kidney disease, ask your doctor first.` }
  },

  food_target: (r): Out => {
    const c = foodCheck(r.snapshot)
    if (c.status === 'none') {
      const o = HANDLERS.calories(r)
      return isMinor(r.snapshot.profile) ? o : { ...o, text: `${o.text}${r.snapshot.healthLeftOut ? ' I keep imported Apple Health weights out of chat, so for your target look under Food, Targets.' : ''}`, links: o.links ?? [TARGETS_LINK] }
    }
    return { text: c.proposal ? `I'd ${c.title.charAt(0).toLowerCase()}${c.title.slice(1)}. Here's why, and it's your call.` : c.text, proposal: c.proposal, links: c.status === 'careful' ? [] : [TARGETS_LINK] }
  },
  calories: ({ snapshot: s, text }): Out => {
    if (isMinor(s.profile)) return { text: "At your age, eating enough matters more than eating less. Have regular meals with protein, carbs, fruit and vegetables. If you're worried about your weight, talk to a parent and a doctor rather than cutting food." }
    const cut = /\b(cut|cutting|lose|losing|deficit|lean|fat loss|shred\w*)\b/i.test(text) || (!/\b(bulk|gain|surplus)/i.test(text) && s.profile.goal === 'fat_loss')
    if (cut && !knownAdult(s.profile)) return { text: "Add your age to your profile and I can talk about losing fat safely. Until then: keep protein high, keep lifting, and don't skip meals.", links: [{ label: 'Open your profile', href: '#/profile' }] }
    const t = weightTrend(s, s.now)
    const trend = t ? ` Right now you're ${Math.abs(t.percentPerWeek) < 0.15 ? 'holding steady' : `${t.perWeek > 0 ? 'gaining' : 'losing'} about ${Math.abs(t.perWeek)} ${s.profile.unit} a week`}.` : ' Weigh in two or three mornings a week so I can see your trend.'
    return { text: (cut
      ? 'To lose fat and keep muscle, go slowly. Up to about 1% of your bodyweight a week is plenty. Keep protein high and keep lifting heavy.'
      : 'To gain muscle, eat a little more than you burn and aim to gain slowly. If the scale is flat for three weeks, add a small snack a day.') + trend }
  },

  bodyweight: ({ snapshot: s }) => {
    const t = weightTrend(s, s.now)
    const last = s.bodyweights.at(-1)
    return { text: t ? `You're at ${t.latest} ${s.profile.unit}${Math.abs(t.percentPerWeek) < 0.15 ? ' and holding steady' : `, ${t.perWeek > 0 ? 'up' : 'down'} about ${Math.abs(t.perWeek)} ${s.profile.unit} a week`} over the last ${t.days} days.`
      : `${last ? `Your last weigh-in was ${fmtWeight(last.weight)} ${last.unit}, ${daysAgoLabel(last.date, s.now)}. ` : ''}I need three weigh-ins over ten days or more to see a trend.${s.healthLeftOut ? ' I keep imported Apple Health numbers out of chat. You can see them under Progress and in your weekly summary.' : ''}`, links: [{ label: 'Log bodyweight', href: '#/progress/body' }] }
  },

  reps: ({ snapshot: s }) => ({ text: s.profile.goal === 'strength'
    ? 'For strength, do 2 to 3 hard sets of heavy weight, around 3 to 6 reps, on your main lifts. Do 6 to 12 on the rest.'
    : `For muscle, most sets between 6 and 12 reps work well, stopping 1 to 3 reps before you'd fail. Aim for about ${WEEKLY_SETS_GOAL} hard sets per muscle a week.` }),
  rest: () => ({ text: 'Rest 2 to 3 minutes on big lifts like squats, presses and rows, and 1 to 2 on smaller ones like curls and raises. If your reps drop a lot from set to set, rest longer.' }),
  warmup: (_r, lift) => ({ text: `Do 5 easy minutes, then 2 or 3 lighter sets of ${lift ? lift.name : 'your first lift'}: about half your working weight for 8, then about 75% for 3 or 4. Mark them as warm-ups so they don't count. Later lifts usually need one light set or none.` }),
  form: (_r, lift) => ({ text: !lift ? 'Which lift? In general: control the way down, use the full range you can own, and stop the set when your form changes.'
    : lift.formNotes ? `${lift.name}: ${lift.formNotes}` : `I don't have written cues for ${lift.name}. In general: control the way down, use the full range you can own, and stop the set when your form changes. A video from the side helps you check.`,
  links: lift ? [{ label: `Open ${lift.name}`, href: `#/exercises/${lift.id}` }] : [] }),
  cardio: () => ({ text: "Cardio won't cost you muscle in normal amounts. Two or three sessions of 20 to 30 minutes a week is a good base. Do it after lifting or on another day, and go easier before leg day." }),
  supplements: ({ snapshot: s }) => ({ text: isMinor(s.profile)
    ? "Skip pre-workout. You don't need any supplement to grow at your age: regular meals, protein with each one and 8 or more hours of sleep do far more. If you're curious about creatine, ask a parent and your doctor first."
    : 'Creatine is the one with solid evidence: 3 to 5 g a day, any time. Protein powder is just convenient food, and caffeine can help a hard session. Skip the rest. If you take medicine or have kidney problems, check with a doctor first.' }),
  motivation: ({ snapshot: s }) => {
    const last = s.workouts.at(-1)
    if (last && daysAgoLabel(last.date, s.now) === 'today') return { text: 'You already trained today. That\'s not lazy, that\'s your body asking for the recovery it earned. Eat, sleep, and come back ready. If low mood is hanging around outside the gym too, it\'s worth telling someone you trust.', chips: ['What do I lift next?', 'Am I recovered?'] }
    return { text: `${last ? `You've logged ${plural(s.workouts.length, 'workout')}, the last one ${daysAgoLabel(last.date, s.now)}. ` : ''}You don't need to feel like it. Champions have plenty of days they'd rather be on the couch. They just lose that argument on purpose. Do the first two sets. If you still want to leave after that, you have my blessing. If low mood is hanging around outside the gym too, it's worth telling someone you trust.`, chips: ['What should I do today?', 'What if I only have 30 minutes?'] }
  },
} satisfies Record<string, Handler>
type Intent = keyof typeof HANDLERS

/** First match wins, so the more specific questions come first. */
const INTENTS: [Intent, RegExp][] = [
  ['bulk_or_cut', /\b(bulk\w*|cut(ting)?|gain|lose)\b.{0,20}\b(or|vs|versus)\b.{0,20}\b(bulk\w*|cut(ting)?|gain|lose|recomp)\b|\bshould i (be )?(bulk\w*|cut(ting)?)\b(?! (out|back|down))/],
  ['my_max', /\b(what('?s| is| are)|estimate|calculate|guess)\b.*\bmy\b.*\b(1 ?rm|max(es)?|one[- ]rep max)\b/],
  ['roast', /\broast\b/],
  ['joke', /\b(joke|make me laugh|say something funny)\b/],
  ['brag', /\b(just|finally|today i|i) (hit|got|pulled|pushed|benched|squatted|deadlifted|pressed|repped|pr'?d)\b.*(\d|\bpr\b|\bpb\b|plates?)|\b(new|hit a|got a) (pr|pb|personal (record|best))\b(?!.*\?)/],
  ['week_n', /\b(lift|do|happens?|train\w*|weights?|sets|what'?s) (in|on|for|during) week \d/],
  ['food_target', /^(?!.*\bprotein\b).*\b(am i eating (enough|too (much|little))|should i (eat|be eating) (more|less)|(change|adjust|raise|increase|up|lower|drop|cut|update|check|right|good|ok|okay|enough|too (high|low)) .{0,12}\b(calories|calorie target|food target|macros)|(calorie|food) targets?|(calories|macros) (right|ok|okay|good|enough|too (high|low))|(not|stopped|aren'?t|isn'?t|can'?t|why).{0,14}(losing|gaining|lose|gain) (any |much )?(weight|fat))\b/],
  ['calories', /\b((how much|what) should i (eat|be eating)|(lose|gain|drop) (\d+|a few|some) ?(lbs?|pounds?|kgs?|kilos?))\b/],
  ['plan_why', /\bwhy (this|that|the|my) (plan|program)\b/],
  ['weight_why', /\bwhy\b.*\b(weights?|lighter|heavier|less|more|same|go(ing)? (up|down)|drop\w*|lower|numbers?|targets?)\b/],
  ['pain', /\b(hurts?|hurting|pain(ful)?|ache[sd]?|aching|injur\w*|tweak\w*|strain\w*|pinch\w*)\b/],
  ['swap', /\b(swap|replace\w*|alternatives?|substitut\w*|instead of|other than|(machine|rack|bench|station) (is )?(busy|taken|broken))\b/],
  ['plan', /\bonly (have|got|do) (\d|one|two|three|four|five) (days?|workouts?) (a|per|each|every) week\b/],
  ['short_time', /\b(\d+ min\w*|short on time|no time|quick workout|only (have|got) (\d+|an hour|half an hour|a few min\w*|a little time)|in a hurry)\b/],
  ['motivation', /\b(don'?t|do not) (really )?(want to|feel like) (go(ing)?|train(ing)?|lift(ing)?|work(ing)? ?out|the gym|it)\b/],
  ['light_week', /\b(de-?load\w*|light(er)? week|week off|burn(ed|t) out|overtrain\w*|exhausted|run down|so tired|worn out|(i'?m|im|i am|feel(ing)?) (so |really |totally )?(cooked|gassed|fried|smoked|beat up|wiped))\b/],
  ['when_up', /\bwhen\b.*\b(add|increase|go up|raise|move up|heavier)\b/],
  ['time_off', /\b((missed|skipped|took|had|been) (a |an |the |my )?(whole |few |couple (of )?|\d+ |two |three |last )?(weeks?|days? off|months?|time off)|(was|been|got|am|i'm) (really |so )?(sick|ill)|(back|return\w*) (from|after|to (the gym|training|lifting))|(week|weeks|time|month) (off|away)|(going|leaving) (on|for) (vacation|holiday|a trip)|travel\w* (next|this|for a|until)|haven'?t (trained|lifted|been|worked out))\b/],
  ['goal_lift', /\b(how long|when (will|can)|(get|hit|reach|take) .*\bto\b|want to (hit|reach|bench|squat|deadlift|press)|goal|how do i (get|hit|reach))\b.*\d/],
  ['on_track', /\b(on track|how('?s| is) (my|the) (plan|program) going|what week|which week|behind schedule)\b/],
  ['routine_check', /\b(is|are|does|rate|judge|review|check)\b.*\b(my |the )?(program|routine|split)\b.*\b(good|ok|okay|enough|work|bad|any|balanced|right)\b|\b(rate|review|check|judge) my (program|routine|split)\b/],
  ['next_lifts', /\b(what|which)\b.*\b(lift|weights?)\b.*\b(next|today|tomorrow|tonight)\b/],
  ['plan', /\b((make|build|create|give|write|design|start|set up|need|want|get|new|different|\d+[- ]?weeks?|(one|two|three|four|six|eight|ten|twelve)[- ]weeks?|training|workout) .*\b(plan|program|programme|block)|plan (my|the|out|for)\b(?! today| tonight| tomorrow| this week| next week)|my plan\b|make it .*(weeks?|days?)|(want to|gonna|going to|gotta|trying to|how (do|can) i) (get|be|look) (much |a lot |way |more )?(strong|big|lean|jack|fit|swole|yoked|buff|shred|ripped|huge)\w*|get me ready|get ready for|look (my best|good|better|great|jacked|bigger)|(in|within|next) (about )?(\d+|two|three|four|five|six|seven|eight|nine|ten|twelve|a few) (weeks|months)|before (summer|my (wedding|trip|vacation))|(can|could) only (train|lift|work ?out|go|do) (\d|one|two|three|four|five) (days?|times|x)|((get|grow|build|want) .*\b(big(ger)?|huge)\b))\b/],
  ['ready_up', /\b(ready to (go up|increase|add)|(go|move) up on|add (more )?weight|increase (the )?weight|earned)\b/],
  ['warmup', /\bwarm(ing)?[- ]?ups?\b/],
  ['form', /\b(form|technique|cues?|how (do|to|should) (i |you )?(do|perform))\b/],
  ['weight', /\b(what|which|how much|how heavy)\b.*\b(weight|load|heavy|lift|use|put on|start)\b(?!.*\b(lose|gain)\b)/],
  ['focus', /\b(focus\w*|priorit\w*|(should i|to|i need to) work on|concentrate on|(plan|goals?) for (this|next) week)\b/],
  ['week', /\b((how was|review|summar\w*|recap) (my|the|this|last)?\s*(week|weekly)?|weekly (summary|review)|last week)\b/],
  ['change', /\b(what should i change|change (my|the) (routine|program|split|plan)|optimi[sz]e|improve my (routine|program|split|plan))\b/],
  ['recovered', /\b(recover\w*|sore|soreness|doms|ready to train|fresh)\b/],
  ['stuck', /\b(stuck|plateau\w*|stall\w*|not (progressing|improving|getting stronger)|going nowhere)\b/],
  ['protein', /\bprotein\b/],
  ['calories', /\b(calories?|kcal|bulk\w*|cut(?! (it|them|volume|sets|back|out|down|the|my))|cutting(?! (it|volume|sets|back|out|down))|deficit|surplus|lose (weight|fat)|gain (weight|muscle)|fat loss|get lean|diet|what should i eat)\b/],
  ['bodyweight', /\b(body ?weight|weigh|scale|my weight)\b/],
  ['sleep', /\b(sleep\w*|slept|insomnia)\b/],
  ['supplements', /\b(creatine|supplements?|pre-?workout|bcaas?|caffeine|vitamins?)\b/],
  ['cardio', /\b(cardio|running|run|treadmill|bike|cycling|conditioning|hiit)\b/],
  ['today', /\b(today|tonight|tomorrow|next workout|what should i (do|train|hit)|what'?s next|which day)\b/],
  ['volume', /\b(volume|(add|do) (more|extra) sets|how many sets|enough (sets|work|volume)|(train|work|hit)\w* .*enough|enough\b.*\b(chest|back|legs?|arms?|shoulders?)|weak point|neglect\w*|lagging)\b/],
  ['rest', /\b(rest (time|between|period|for)|how long .*rest|rest\b.*\bsets)\b/],
  ['reps', /\b(reps?|rep range|sets)\b/],
  ['consistency', /\b(missed|skipped|skip|consisten\w*|how often|days (a|per) week|streak)\b/],
  ['motivation', /\b(motivat\w*|hype me|pep talk|fire me up|pump me up|lazy|don'?t (want|feel like)|can'?t be bothered|give up|quit)\b/],
  ['progress', /\b(gain[sz]|progress\w*|pr|prs|stronger|improv\w*|going up|how('?s| is| are| am)|(my|personal|all[- ]time) best|record|max|1rm)\b/],
  ['help', /^\W*(please )?help( me)?\W*$|\b(what can you|who are you|what do you do|are you (an? )?(ai|real|human|bot))\b/],
  ['thanks', /\b(thanks?|thank you|thx|cheers|appreciate)\b/],
  ['hello', /^\W*(hi|hey|hello|yo|sup|good (morning|evening|afternoon))\b(\W+\w+){0,3}\W*$/],
]

const WHY: Partial<Record<Intent, string>> = {
  when_up: 'Reaching the top on every set shows the weight has become easy enough to add to. One good set could be luck.',
  time_off: 'Studies of people who lift find that strength mostly holds for about four weeks without training. The lighter start is there to limit soreness and let your joints catch up.',
  ready_up: 'Reaching the top of the range on every set shows the weight has become easy enough to add to. A small jump puts you back at the bottom of the range with room to grow.',
  weight: 'Small steps you can finish beat big jumps you can’t. Adding reps first, then weight, keeps your form steady while you get stronger.',
  volume: 'Research points to about 10 hard sets per muscle a week as a good amount for growth. One extra set at a time shows whether it helps before you spend more effort.',
  light_week: 'Fatigue builds faster than strength shows. A week of less work lets it drop, and coaches widely use one when a lifter feels run down.',
  stuck: 'Repeating a weight you keep missing mostly trains the miss. Going about 10% lighter lets you get clean reps and build momentum back past it.',
  progress: 'I compare your best set each session using an estimated one-rep max, so 5 reps at a heavy weight and 10 at a lighter one can be judged together.',
  food_target: 'Weight jumps around day to day, so I judge it over at least two weeks. Studies of lifters point to gaining about 0.25 to 0.5% of your bodyweight a week, or losing 0.5 to 1%. Faster gains mostly add fat, and faster losses cost muscle. Small steps let us see what each one did.',
  protein: 'Muscle is built from protein. Studies show gains level off for most people at around 1.6 g per kg a day.',
  recovered: 'I estimate it from the sets you logged and how long ago. More sets take longer to fade, from about two days up to five.',
  focus: 'I pick these from your weekly summary: what held you back most last week, in the order it matters. Showing up comes first, then sleep and food, then the routine.',
  rest: 'More rest lets you do more good reps, and those are what drive progress.',
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

export function ruleReply(r: CoachRequest): CoachReply {
  const t = r.text.toLowerCase().replace(/[\u2018\u2019]/g, "'")
  let lift = findLift(t, r.snapshot)
  let muscles = findMuscles(t)
  const [lastIntent, lastId] = (r.lastTopic ?? '').split(':') as [Intent | '', string | undefined]
  const known = lastIntent && lastIntent in HANDLERS ? (lastIntent as Intent) : null

  if (/^\W*(but )?(why|how come)\b.{0,25}$/.test(t) && known) {
    if (known === 'plan' || known === 'on_track') return finish(HANDLERS.plan_why(r), 'plan_why')
    if (known === 'next_lifts' || known === 'weight') return finish(HANDLERS.weight_why(r, lastId ? r.snapshot.exercises.get(Number(lastId)) ?? null : null), 'weight_why', lastId)
    const why = WHY[known]
    if (why) return finish({ text: why }, known, lastId)
  }
  const pain = INTENTS.find(([i]) => i === 'pain')![1].test(t.replace(NO_PAIN, ' ')) && !PAIN_GENERAL.test(t)
  const last = noteFor(r.lastTopic)
  if (last && !pain) {
    // "yes" to a question SHEA asked at the end of an answer
    const said = /^\W*(yes|yeah|yep|yup|sure|i do|i am|it is|no|nope|nah|not really|i don'?t|i'm not)\b.{0,20}$/.exec(t)?.[1]
    if (said && last.ask) return ruleReply({ ...r, text: /^(yes|yeah|yep|yup|sure|i do|i am|it is)$/.test(said) ? last.ask.yes : last.ask.no, lastTopic: null })
    if (MORE.test(t)) return last.more
      ? { text: last.more, links: sourceLink(last), chips: last.chips ?? [], proposal: null, topic: `note:${last.id}` }
      : { text: `That's the short of it. ${last.src ? 'The research I lean on is linked below if you want to read it yourself.' : 'It comes from what coaches see work, more than from studies.'} What part are you stuck on?`, links: sourceLink(last), chips: last.chips ?? [], proposal: null, topic: `note:${last.id}` }
  }
  if (/\b(what|do) (do )?you (remember|know) about me\b|\bwhat have i told you\b/.test(t)) return aboutYou(r.snapshot)
  if (!pain && !t.includes('?')) {
    const told = notice(r.text, r.snapshot.now).filter((m) => m.kind !== 'goal')
    if (told.length > 0 && (findNotes(t, null, 1)[0]?.score ?? 0) < 0.75) {
      return finish({ text: `Got it. I'll keep that in mind: ${listWords(told.map((m) => m.text.charAt(0).toLowerCase() + m.text.slice(1)))}. What do you want to work on?`, chips: ['What should I do today?', 'Make me a plan'] }, 'memory' as Intent)
    }
    if (askedPrivate(t)) return finish({ text: 'I don\'t keep health or personal details from chat. If it\'s an area to work around, add it under injuries in your profile and I\'ll respect it everywhere.', links: [{ label: 'Open your profile', href: '#/profile' }] }, 'memory' as Intent)
  }
  const two = pain ? null : bothParts(r)
  if (two) return two

  const term = pain ? null : findTerm(t)
  let intent = pain ? 'pain' as const : INTENTS.find(([i, re]) => i !== 'pain' && re.test(t))?.[0] ?? null
  const note = pain ? null : pickNote(r, intent, term, last, lift)
  if (note && !allowed(note, r.snapshot)) return finish({ text: CAREFUL_TEXT }, 'food_target')
  if (note) return noteReply(note, r, lift)
  if (term) {
    const o = termReply(term, r.snapshot)
    return { text: o.text, links: [], chips: o.chips ?? [], proposal: null, topic: `term:${term.id}` }
  }
  // "what about squats?" keeps the last question and changes the lift or muscle
  if (known && (lift || muscles.length > 0) && (intent === null || /^\W*(and|what about|how about)\b/.test(t)) && !(intent && intent !== 'progress')) intent = known
  // "swap it" keeps the lift and changes the question
  if (intent && !lift && muscles.length === 0 && lastId && /\b(it|that|this|that one)\b/.test(t)) {
    if (/^\d+$/.test(lastId)) lift = r.snapshot.exercises.get(Number(lastId)) ?? null
    else if (lastId in MUSCLE_LABELS) muscles = [lastId as Muscle]
  }
  if (intent === null) intent = lift ? 'progress' : muscles.length > 0 ? 'volume' : null
  // "how is my back?" is about a muscle, not one lift
  if (intent === 'progress' && !lift && muscles.length > 0) intent = 'volume'

  if (intent === null) {
    const close = findNotes(t).filter((x) => x.score >= 0.3).map((x) => x.note.title)
    return finish(close.length > 0
      ? { text: "I'm not sure I caught that one. Is it one of these? If not, say it another way and tell me a bit more.", chips: close }
      : { text: "That one's outside my playbook. I'm best with training, technique, recovery, food and your own log.", chips: ['What should I do today?', 'How was my week?', 'What can you do?'] }, null)
  }
  const out = withPlan(HANDLERS[intent](r, lift, muscles), r.snapshot)
  if (intent === 'food_target') return finish(out, intent) // "raise my calories" isn't about lateral raises
  return finish(out, intent, lift ? String(lift.id) : muscles.length === 1 ? muscles[0] : undefined)
}

// ---- General questions: what the research says ----

/** Asks about pain in general, or a joint that clicks, rather than reporting pain. */
const PAIN_GENERAL = /\b(train|work|lift|push)\w* (through|with|around) (the |an? |my )?(pain|injury|ache)|\bhow much pain\b|\b(chronic|long[- ]term|bad) \w* ?(back|knee|shoulder)s?\b.*\b(want|can|start|safe)\b|\b(avoid|prevent)\w* .*\binjur|\b(getting|get) injured\b|\bback from an injury\b|\bbad for (your|my) (knees|back|shoulders|joints)\b/
/** "they don't hurt", "no pain": said to rule it out. */
const NO_PAIN = /\b(no|not|without( any)?|never|(does|do|did|is|are|was)(n'?t| not)|zero)( really| actually| even| in)?( any)? (hurts?|hurting|pain(ful)?|ach(e|es|ing))\b/g
const MORE = /^\W*(but |ok(ay)? |and )?(why|how come|tell me more|more( info| detail\w*)?|explain( more| that)?|go on|like what|what do you mean|says who|what('?s| is) the (science|evidence|research|source)|source|really|how (strong|good|solid) is the (evidence|research|science)|is that proven)\b.{0,20}$/
/** Answers with no numbers of their own, so a closer note beats them easily. */
const GENERAL = new Set<Intent>(['form', 'warmup', 'rest', 'reps', 'supplements', 'cardio', 'sleep'])
/** Also cover general questions, but hold numbers from the log. A note needs to be a near-exact match. */
const MIXED = new Set<Intent>(['plan', 'progress', 'volume', 'calories', 'stuck', 'weight', 'change', 'focus', 'help', 'recovered', 'consistency', 'motivation', 'swap', 'protein', 'bodyweight', 'today', 'routine_check'])

function pickNote(r: CoachRequest, intent: Intent | null, term: Term | null, last: Note | null, lift: CoachExercise | null): Note | null {
  const t = r.text.toLowerCase()
  // They asked what a word means, and the glossary has it.
  if (term && !term.any) return null
  let top = findNotes(t, last, 1)[0]
  // "when should I take it?" after an answer about creatine
  if (last && (!top || top.score < 0.6) && t.split(/\s+/).length <= 9 && /\b(it|that|this|them|one|those)\b|^(and|so|but|ok(ay)?|then|when|how|what about)\b/.test(t)) {
    const again = findNotes(`${last.title} ${t}`, last, 1)[0]
    // The new message has to fit that note too, or "I hate it" would get the same answer twice.
    const fits = again && findNotes(t, last, 40).some((h) => h.note === again.note && h.score >= 0.2)
    if (fits && again.score > (top?.score ?? 0)) top = again
  }
  if (!top) return null
  const need = term ? 0.9 : intent === null ? 0.55 : GENERAL.has(intent) ? 0.55 : MIXED.has(intent) ? 0.75 : intent === 'time_off' && (r.snapshot.workouts.length === 0 || /\b(months?|years?|sick|ill)\b/.test(t)) ? 0.75 : 2
  if (intent && !GENERAL.has(intent)) {
    // About their own log, whatever else it sounds like
    if (/\bhow('?s| is| are| was) my\b|\bam i\b.*\b(ready|recovered|on track|progress\w*|stronger|consistent)\b|\bdo i train\b|\b(am|do) i\b.*\benough\b|\bmake me a\b/.test(t)) return null
    // "bench?", "get stronger": one word is too little to go on. A lift's own weight comes from the log.
    if (tokens(t).filter((w) => w !== 'howto').length < 2 && (intent === 'plan' || intent === 'calories')) return null
    if (intent === 'weight' && lift && !/\b(strong|strength|percent\w*|%)/.test(t)) return null
  }
  if (lift && tokens(t).length < 2) return null
  return top.score >= need ? top.note : null
}

function noteReply(n: Note, r: CoachRequest, lift: CoachExercise | null): CoachReply {
  const s = r.snapshot
  const level = /\b(beginner|new to|never|just (started|joined|signed)|first (time|day))\b/i.test(r.text) ? 'new' : levelOf(s)
  let text = noteText(n, s, level)
  let proposal: Out['proposal'] = null
  const links = sourceLink(n)
  if (n.own === 'stall') {
    const o = lift ? HANDLERS.progress(r, lift) : HANDLERS.stuck(r, null)
    if (o.proposal) { text = `${o.text}\n\n${text}`; proposal = o.proposal }
  } else if (n.own === 'volume' && n.muscles && workoutsPerWeek(s, lastFullWeek(s.now), 4).filter((x) => x > 0).length >= 2) {
    const o = HANDLERS.volume(r, null, n.muscles)
    text = `${text}\n\n${o.text}`; proposal = o.proposal
  }
  const o = withPlan({ text, proposal }, s)
  // Asked once: not again when the same note comes back.
  const ask = n.ask && r.lastTopic !== `note:${n.id}` ? n.ask : null
  return {
    text: ask ? `${o.text} ${ask.q}` : o.text, links, proposal: (o.proposal as ChangeProposal | null | undefined) ?? null,
    chips: ask ? ['Yes', 'No', ...(n.chips ?? [])] : n.chips ?? (n.more ? ['Tell me more'] : []), topic: `note:${n.id}`,
  }
}

/** Two questions in one message get two answers. */
function bothParts(r: CoachRequest): CoachReply | null {
  const parts = r.text.split(/[?.!]+\s+|,? (?:and|also|plus) (?=(?:how|what|should|is|are|do|does|can|when|which)\b)/i).filter((p) => p.trim().split(/\s+/).length >= 3)
  if (parts.length < 2) return null
  const hits = parts.map((p) => findNotes(p, null, 1)[0]).filter((h) => h && h.score >= 0.7 && allowed(h.note, r.snapshot)).map((h) => h.note)
  const two = [...new Set(hits)].slice(0, 2)
  if (two.length < 2) return null
  return {
    text: `Two good questions. ${two.map((n) => noteText(n, r.snapshot)).join('\n\n')}`.replace(/^Two good questions\. (?=.*)/, two.some((n) => n.care) ? '' : 'Two good questions. '),
    links: two.flatMap(sourceLink), chips: two.flatMap((n) => n.chips ?? []).slice(0, 3), proposal: null, topic: `note:${two[1].id}`,
  }
}

function aboutYou(s: CoachSnapshot): CoachReply {
  const p = s.profile, m = s.memory ?? []
  const known = [p.goal && `your goal is ${{ muscle: 'building muscle', strength: 'getting stronger', fat_loss: 'losing fat', recomp: 'building muscle and losing fat', health: 'general health' }[p.goal]}`,
    p.experience && `you're ${p.experience === 'beginner' ? 'new to lifting' : `at ${p.experience} level`}`, p.training_days !== null && `you want to train ${plural(p.training_days, 'day')} a week`].filter(Boolean) as string[]
  return finish({
    text: `${known.length > 0 ? `From your profile: ${listWords(known)}. ` : ''}${m.length > 0 ? `From our talks:\n${m.map((x) => `• ${x}`).join('\n')}\nYou can delete any of it under Options.` : 'You haven\'t told me much else yet. Tell me when you train, what you have to train with, or what you\'re working toward, and I\'ll keep it in mind.'}`,
    links: [{ label: 'Open your profile', href: '#/profile' }],
  }, 'memory' as Intent)
}

/** While a plan runs it already sets the weights, so a separate card for one would compete with it. */
function withPlan(o: Out, s: CoachSnapshot): Out {
  const c = o.proposal?.change
  if (c?.kind !== 'load' || !runningPlan(s)) return o
  const t = nextTarget(s, c.exerciseId)
  if (!t) return { ...o, proposal: null }
  const name = s.exercises.get(c.exerciseId)!.name
  return {
    ...o, proposal: null,
    text: `${o.text.replace(/ (Here is the first|Start with one)\.$/, '')} ${t.from !== t.to ? `Your plan takes ${name} from ${targetText(t)} and fills it in for you.` : `Your plan keeps ${name} at ${targetText(t)} for now. ${t.reason}`}`,
  }
}

function finish(o: Out, intent: Intent | null, id?: string): CoachReply {
  return {
    text: o.text, links: o.links ?? [], chips: o.chips ?? [], proposal: (o.proposal as ChangeProposal | null | undefined) ?? null,
    topic: intent ? (id ? `${intent}:${id}` : intent) : null,
  }
}

export const builtInEngine: CoachEngine = { id: 'built-in', reply: async (r) => withVoice(ruleReply(r), r.text, r.history.length >> 1) }
