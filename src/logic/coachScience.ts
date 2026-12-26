// Finds what SHEA knows about a general question. Runs on the phone, for the built-in coach and for the AI's notes.
import { NOTES, noteById, SOURCES, type Note } from './science'
import { DAY_MS, isMinor, knownAdult, type CoachSnapshot } from './coachData'
import type { CoachLink } from '../db/types'

const STOP = new Set(('a an and are be been i im ive id me my you your he his him it its is was were am the this that these those of to in on for with at by from as so if or but do does did doing done can could '
  + 'should would will shall may might must have has had having get gets getting got just really very some any there then than about into out up down off over what whats which who how when where why because '
  + 'also too shea coach hey hi hello please thanks tell know think want wanna need like good best better ok okay right much many lot more most not no dont doesnt cant cannot isnt arent wont now still even own way '
  + 'help thing things make makes made give go going goes start see say said ever always never keep use using work working works actually been being wondering question bit kind sort lately').split(' '))
// A few of the words above carry the meaning in some questions, so they are turned into signals first.
const PHRASES: [RegExp, string][] = [
  [/\b(im|am|is|at|age|aged|turned|turning) (5\d|6\d|7\d|8\d)\b(?! ?(lbs?|kgs?|pounds|kilos|percent|%|min\w*|reps?|days?))|\b[5-8]\d ?(year|yr|yo)s?( olds?)?\b/g, ' old '],
  [/\b(im|am|is|at|age|aged|turned|turning) 1[0-7]\b(?! ?(lbs?|kgs?|pounds|weeks?|min\w*|reps?|days?|months?))|\b1[0-7] ?(year|yr|yo)s?( olds?)?\b/g, ' teenager '],
  [/\bknees? (go|going|goes|come|coming|fall|falling|bend|dive|diving) in(ward)?s?\b/g, ' knee cave '], [/\bsign(ed)? up\b|\bjust joined\b/g, ' joined '],
  [/\bv[- ](shape|taper)d?\b/g, ' vtaper '], [/\blast night\b/g, ' '],
  [/\bhow (do|can|should|would) (i|you|we)\b|\bhow to\b|\b(teach|show) me( how)?\b/g, ' howto '],
  [/\b(proper(ly)?|correct(ly)?|form|technique|cues?)\b/g, ' howto '],
  [/\bhow often\b|\bhow many (days|times)\b|\b(days|times) (a|per) week\b/g, ' howoften '], [/\bhow long\b/g, ' howlong '],
  [/\bhow (much|many)\b/g, ' howmuch '], [/\bwork(ing|ed)?[- ]?outs?\b/g, ' workout '],
  [/\bfull body\b/g, ' fullbody '], [/\blose weight\b|\bweight loss\b|\blos(e|ing) fat\b|\bfat loss\b|\bburn(ing)? fat\b/g, ' losefat '],
  [/\bgain(ing)? weight\b/g, ' gainweight '], [/\bpull ?-?ups?\b|\bchin ?-?ups?\b/g, ' pullup '], [/\bpush ?-?ups?\b/g, ' pushup '],
  [/\bfirst time\b|\b(brand )?new to\b|\bcomplete beginner\b|\bnever (been|lifted|worked|trained|done)\b|\bnewbie\b|\bnoob\b/g, ' beginner '],
  [/\brdls?\b/g, ' romanian deadlift '], [/\b(ohp|military press|shoulder press)\b/g, ' overhead press '], [/\bbench( ?press(ing)?|ing|ed)?\b/g, ' bench '],
  [/\bworn out\b|\bexhausted\b|\bdrained\b/g, ' tired '], [/\brest day\b/g, ' restday '], [/\blower back\b/g, ' lowback '], [/\bmind muscle\b/g, ' feel '],
  [/\bto failure\b/g, ' failure '], [/\b1 ?rm\b|\bone rep max\b/g, ' max '], [/\bblood pressure\b|\bhypertension\b/g, ' bloodpressure '],
  [/\bpick up\b/g, ' '], [/\bback off\b|\bbackoff\b/g, ' backoff '], [/\boff the floor\b/g, ' offfloor '], [/\bcave|caving|collaps\w*|buckl\w*/g, ' cave '],
]
const SAME: Record<string, string> = {
  booty: 'glute', butt: 'glute', bum: 'glute', glutes: 'glute', pecs: 'chest', pec: 'chest', tris: 'tricep', triceps: 'tricep', biceps: 'bicep', bis: 'bicep', calves: 'calf', abs: 'ab', sixpack: 'ab',
  delts: 'shoulder', delt: 'shoulder', hammies: 'hamstring', hams: 'hamstring', thighs: 'quad', legs: 'leg', bigger: 'grow', big: 'grow', build: 'grow', growth: 'grow', wider: 'grow', size: 'grow', huge: 'grow', thicker: 'grow',
  hypertrophy: 'grow', gains: 'grow', muscles: 'muscle', lifting: 'lift', weights: 'lift', training: 'train', exercising: 'train', exercise: 'exercise', gym: 'gym', running: 'run', jog: 'run', jogging: 'run',
  ill: 'sick', flu: 'sick', cold: 'cold', older: 'old', elderly: 'old', aged: 'old', kid: 'teenager', teen: 'teenager', period: 'cycle', periods: 'cycle', menstrual: 'cycle', drinking: 'drink', booze: 'alcohol', beer: 'alcohol', drunk: 'alcohol',
  coffee: 'caffeine', preworkout: 'caffeine', slept: 'sleep', sleeping: 'sleep', plateaued: 'plateau', stalled: 'plateau', stuck: 'stuck', hurts: 'hurt', hurting: 'hurt', painful: 'hurt', pain: 'hurt', vegetarian: 'vegan',
  resting: 'rest', ab: 'ab', dumbbells: 'dumbbell', db: 'dumbbell', shoes: 'shoe', nervous: 'scared', deadlifting: 'deadlift', squatting: 'squat', busy: 'time', lighter: 'light', holiday: 'vacation', trip: 'travel', hotel: 'hotel',
  aches: 'ache', ruin: 'kill', packed: 'crowded', membership: 'joined', mum: 'mom', grandma: 'mom', dad: 'mom', newborn: 'baby', wegovy: 'glp1', ozempic: 'glp1', mounjaro: 'glp1', zepbound: 'glp1', semaglutide: 'glp1', tirzepatide: 'glp1', grew: 'grow', diabetic: 'diabetes', arthritic: 'arthritis', pee: 'leak', leaking: 'leak', posture: 'posture',
}
function stem(w: string): string {
  if (SAME[w]) return SAME[w]
  let x = w
  if (x.length > 5 && x.endsWith('ing')) x = x.slice(0, -3)
  else if (x.length > 4 && x.endsWith('ed')) x = x.slice(0, -2)
  else if (x.length > 3 && x.endsWith('s') && !x.endsWith('ss')) x = x.slice(0, -1)
  if (x.length > 4 && x.at(-1) === x.at(-2) && !/[sl]$/.test(x)) x = x.slice(0, -1)
  x = x.length > 4 && x.endsWith('e') ? x.slice(0, -1) : x
  return SAME[x] ?? x
}
export function tokens(text: string): string[] {
  let t = ` ${text.toLowerCase().replace(/[\u2018\u2019']/g, '').replace(/[^a-z0-9% ]+/g, ' ')} `
  for (const [re, to] of PHRASES) t = t.replace(re, to)
  return [...new Set(t.split(/\s+/).filter((w) => w && !STOP.has(w)).map(stem))]
}

/** Built on the first question, so opening the app doesn't pay for it. */
let ready: { index: { n: Note; t: string[] }[]; weights: Map<string, number> } | null = null
function lookup() {
  if (ready) return ready
  const index = NOTES.flatMap((n) => [...n.q, n.title].map((q) => ({ n, t: tokens(q) }))).filter((x) => x.t.length > 0)
  const seen = new Map<string, Set<string>>()
  for (const { n, t } of index) for (const w of t) seen.set(w, (seen.get(w) ?? new Set()).add(n.id))
  return ready = { index, weights: new Map([...seen].map(([w, ids]) => [w, Math.log(1 + NOTES.length / ids.size)])) }
}
const UNKNOWN = 3.4
const weight = (w: string) => lookup().weights.get(w) ?? UNKNOWN
const sum = (ws: readonly string[]) => ws.reduce((a, w) => a + weight(w), 0)

export interface Hit { note: Note; score: number }

/** Best notes for a message, closest first. 1 = the same question in other words. `about` = what the last answer covered. */
export function findNotes(text: string, about: Note | null = null, max = 3): Hit[] {
  const said = tokens(text)
  if (said.length === 0) return []
  const total = sum(said)
  const best = new Map<Note, number>()
  for (const { n, t } of lookup().index) {
    const both = t.filter((w) => said.includes(w))
    if (both.length === 0) continue
    const hit = sum(both)
    // Mostly: how much of the known question is here. Then: how much of the message it explains.
    let score = 0.55 * (hit / sum(t)) + 0.45 * (hit / total)
    // One everyday word in common ("muscle", "lift") proves little.
    if (both.length === 1 && (said.length > 1 || t.length > 1)) score *= Math.min(1, 0.45 + hit / 9)
    if (about === n) score += 0.05
    if (score > (best.get(n) ?? 0)) best.set(n, score)
  }
  return [...best].map(([note, score]) => ({ note, score })).sort((a, b) => b.score - a.score).slice(0, max)
}

export type Level = 'new' | 'some' | 'experienced'
/** From the profile, or from the log when they never said. */
export function levelOf(s: CoachSnapshot): Level {
  const e = s.profile.experience
  if (e) return e === 'beginner' ? 'new' : e === 'advanced' ? 'experienced' : 'some'
  const first = s.workouts[0]?.date
  if (s.workouts.length < 12) return 'new'
  return first !== undefined && s.now - first > 2 * 365 * DAY_MS && s.workouts.length > 200 ? 'experienced' : 'some'
}

const NO_AGE = "Add your age to your profile and I can talk about gaining or losing weight safely. Until then: regular meals, protein with each one, keep lifting, and don't skip food."
/** Weight talk is off the table for someone who told SHEA about trouble with eating or a pregnancy. */
export const allowed = (n: Note, s: CoachSnapshot) => !(n.weight && s.food?.careful)
export function noteText(n: Note, s: CoachSnapshot, level = levelOf(s)): string {
  if (n.minor && isMinor(s.profile)) return n.minor
  if (n.weight && !knownAdult(s.profile)) return NO_AGE
  return level === 'new' && n.newer ? n.newer : n.text
}
export const sourceLink = (n: Note): CoachLink[] => (n.src ? [{ label: SOURCES[n.src][0], href: SOURCES[n.src][1] }] : [])
export const noteFor = (topic: string | null): Note | null => (topic?.startsWith('note:') ? noteById.get(topic.slice(5)) ?? null : null)
