// The only things AI chat may send off the phone, built field by field from an explicit list.
// Never the name, email, phone number, workout notes, injury notes, food notes or IDs.
import { fmtWeight, plural } from '../format'
import { DAY_MS, isMinor, lastFullWeek, type CoachProfile, type CoachSnapshot } from './coachData'
import { attendance, lowMuscles, muscleName, recentFeels } from './coachChanges'
import type { CoachReply } from './coachEngine'
import { planFacts } from './coachPlanChat'
import { allowed, findNotes, levelOf, noteFor, noteText, tokens } from './coachScience'
import { liftPoints, stall, workingSets, workoutsPerWeek } from './coachLifts'
import { weekSummary } from './coachWeek'
import { daysAgoLabel } from './week'
import { weekStart } from './volume'

/** Shown on the consent screen. Keep in step with coachFacts below. */
export const SENT_WITH_CHAT = [
  'Your message and the last few in this chat',
  'Age, goal, experience, training days, equipment, injury areas, diet and allergies',
  'Your routine, plan and recent lifts, sets and weights',
  'What SHEA remembers from your chats, if you allow it',
  'Bodyweight trend, check-in answers, and calories and protein if you log them',
] as const
export const NEVER_SENT = 'Your name, email, phone number, notes and anything imported from Apple Health are never sent.'

const GOALS: Record<NonNullable<CoachProfile['goal']>, string> = {
  muscle: 'build muscle', strength: 'get stronger', fat_loss: 'lose fat', recomp: 'build muscle and lose fat', health: 'general health',
}
const MAX_LIFTS = 14

/** General training knowledge for this question, written by us. Nothing here is about the person. */
export function scienceNotes(s: CoachSnapshot, rules: CoachReply, text: string, before = ''): string[] {
  const used = noteFor(rules.topic)
  let hits = findNotes(text, used, 4)
  // "and for legs?" only makes sense with the question before it
  if (before && ((hits[0]?.score ?? 0) < 0.6 || tokens(text).length <= 2)) hits = [...findNotes(before, used, 1), ...hits]
  const notes = [...new Set(hits.filter((h) => h.score >= 0.42).map((h) => h.note))].filter((n) => n !== used && allowed(n, s)).slice(0, used ? 2 : 3)
  return [...(used?.more && !isMinor(s.profile) ? [used.more] : []), ...notes.map((n) => noteText(n, s))]
}

/** Plain-text facts for the AI. `rules` is the built-in coach's answer to the same message. */
export function coachFacts(s: CoachSnapshot, rules: CoachReply, text = '', before = ''): string {
  const p = s.profile
  const out: string[] = []
  const line = (label: string, v: string | null | undefined) => { if (v) out.push(`${label}: ${v}`) }

  line('Age', p.age !== null ? String(p.age) : null)
  line('Goal', p.goal && GOALS[p.goal])
  line('Experience', p.experience ?? `not given; their log suggests ${{ new: 'new to lifting', some: 'some experience', experienced: 'years of lifting' }[levelOf(s)]}`)
  line('Wants to train', p.training_days !== null ? plural(p.training_days, 'day') + ' a week' : null)
  line('Equipment', p.equipment?.replace('_', ' '))
  line('Injury areas', p.injuries?.join(', '))
  line('Diet', p.diet)
  line('Food allergies', p.allergies?.join(', '))
  line('Weight unit', p.unit)
  if (s.shareMemory) line('They told you in earlier chats', s.memory?.join('; '))

  line('Routine', s.routine.map((d) => `${d.label} (${d.rows.map((r) => `${s.exercises.get(r.exerciseId)?.name ?? '?'} ${r.sets}x${r.repMin}-${r.repMax}`).join('; ')})`).join(' | '))
  line('Next workout', s.routine.find((d) => d.id === s.nextDayId)?.label)
  line('Workouts logged', String(s.workouts.length))
  const last = s.workouts.at(-1)
  line('Last workout', last ? daysAgoLabel(last.date, s.now) : 'none')
  line('Workouts in each of the last 4 full weeks, oldest first', workoutsPerWeek(s, lastFullWeek(s.now), 4).join(', '))
  line('Workouts this week so far', String(workoutsPerWeek(s, weekStart(s.now), 1)[0]))

  out.push(...planFacts(s))

  const feels = recentFeels(s)
  const recent = [...s.sessions].flatMap(([id, list]) => {
    const e = s.exercises.get(id), session = list.at(-1)
    return e && session && session.date > s.now - 28 * DAY_MS && !e.isCardio ? [{ id, e, session, n: list.length }] : []
  }).sort((a, b) => b.n - a.n).slice(0, MAX_LIFTS)
  if (recent.length > 0) {
    out.push('Recent lifts (last session; best = best set ever):')
    for (const { id, e, session } of recent) {
      const pts = liftPoints(s, id)
      const best = pts.length > 0 ? pts.reduce((a, b) => (b.e1rm > a.e1rm ? b : a)) : null
      const notes = [
        best && `best ${fmtWeight(best.weight)}x${best.reps}`,
        best && best.reps > 1 && best.reps <= 10 && `about ${Math.round(best.e1rm)} for one rep`,
        stall(pts, s.now) && 'stalled',
        feels.get(id)?.[0] && `felt ${feels.get(id)![0]}`,
        e.isAssisted && 'weight is assistance',
        e.equipment === 'cable' && !best && 'cable, not comparable between machines',
      ].filter(Boolean).join(', ')
      out.push(`- ${e.name}, ${daysAgoLabel(session.date, s.now)}: ${workingSets(session).map((x) => `${fmtWeight(x.weight)}x${x.reps}`).join(' ')}${notes ? ` (${notes})` : ''}`)
    }
  }

  const week = lastFullWeek(s.now)
  line('Muscles under 10 hard sets a week, 4-week average', lowMuscles(s, week).map((m) => `${muscleName(m.muscle)} ${m.average}`).join(', '))
  const att = attendance(s, week)
  line('Average workouts a week over 4 weeks', att && `${att.average}${att.short ? ', which is the main thing holding progress back' : ''}`)
  if (s.lightWeeks.some((w) => s.now >= w.from && s.now < w.to)) out.push('Currently in a planned light week.')
  const sum = weekSummary(s, week)
  line('Last week', [sum.headline, ...sum.sections.flatMap((x) => x.points.map((pt) => pt.text))].join(' '))
  line('No data on', sum.unseen.map((u) => u.split('.')[0]).join('; '))

  // "Your" because SHEA is one coach to the user; the AI used to credit a second, built-in one.
  // The fallback answer ("I don't have a good answer") has no topic and would only mislead.
  if (rules.topic) line('Your calculated answer', rules.text)
  line('Change offered on a card under your reply', rules.proposal && `${rules.proposal.title}. ${rules.proposal.reason}`)
  const notes = text ? scienceNotes(s, rules, text, before) : []
  if (notes.length > 0) out.push('', 'YOUR TRAINING KNOWLEDGE (general, from research, not about this person; use what fits the question):', ...notes.map((n) => `- ${n}`))
  return out.join('\n')
}
