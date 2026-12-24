// The coach's first conversation: which questions to ask, in what order, and what SHEA says.
// Pure logic. Answers live on the profile, so the chat can be rebuilt and resumed at any time.
import type { Goal, Profile, ProfileDetails, Unit } from '../db/types'
import { DEFAULT_NAME } from '../db/profileDefaults'
import {
  ACTIVITY, currentAge, DIETS, EQUIPMENT_ACCESS, EXPERIENCE, fmtHeight, GOALS, labelOf, SEXES,
} from './profile'

export type StepId =
  | 'player' | 'name' | 'age' | 'body' | 'sex' | 'goal' | 'goal_weight' | 'experience' | 'training_days'
  | 'equipment' | 'activity' | 'injuries' | 'diet' | 'allergies' | 'contact' | 'done'

export interface InterviewContext {
  profile: Profile
  /** latest bodyweight entry */
  weight: { weight: number; unit: Unit } | null
  /** finished workouts already in the app */
  workouts: number
  /** false = My Gym is turned off, so there is no player to create */
  gym: boolean
  now: number
}

interface Step {
  id: StepId
  ask: (c: InterviewContext) => string
  /** what their answer looks like in the chat; null = skipped */
  answer: (c: InterviewContext) => string | null
  /** leave the question out when it doesn't apply */
  when?: (c: InterviewContext) => boolean
  required?: boolean
}

const WEIGHT_GOALS: readonly (Goal | null)[] = ['muscle', 'fat_loss']

const list = (items: string[] | null, notes: string, none: string) => {
  if (items === null && !notes) return null
  const all = [...(items ?? []), notes].filter(Boolean)
  return all.length ? all.join(', ') : none
}

export const STEPS: readonly Step[] = [
  {
    id: 'player',
    when: ({ gym }) => gym,
    ask: () => 'Hey, I’m SHEA, your coach. First, create your character. That’s you in My Gym, and you can change it any time.',
    answer: ({ profile: p }) => (p.player_look === null ? null : 'That’s me'),
  },
  {
    id: 'name', required: true,
    ask: ({ workouts, gym }) => `${gym ? 'Now the real you.' : 'Hey, I’m SHEA, your coach.'} ${workouts > 0
      ? `Your ${workouts} ${workouts === 1 ? 'workout is' : 'workouts are'} all still here. I just want to know the person behind them. What should I call you?`
      : 'A few quick questions so I can coach you and not some average person. What should I call you?'}`,
    answer: ({ profile: p }) => (p.name === DEFAULT_NAME ? null : p.name),
  },
  {
    id: 'age',
    ask: ({ profile: p }) => `Good to meet you${p.name === DEFAULT_NAME ? '' : `, ${p.name}`}. How old are you? It changes how I think about recovery and calories.`,
    answer: ({ profile: p, now }) => { const a = currentAge(p, now); return a === null ? null : String(a) },
  },
  {
    id: 'body',
    ask: () => 'How tall are you, and what do you weigh right now? A rough number is fine.',
    answer: ({ profile: p, weight }) =>
      [p.height_cm !== null && fmtHeight(p.height_cm, p.unit), weight && `${weight.weight} ${weight.unit}`].filter(Boolean).join(', ') || null,
  },
  {
    id: 'sex',
    ask: () => 'Which should I use for calorie math? The formulas are different for men and women, and that’s the only thing I use it for.',
    answer: ({ profile: p }) => labelOf(SEXES, p.sex),
  },
  {
    id: 'goal',
    ask: () => 'Now the big one. What are we working toward?',
    answer: ({ profile: p }) => labelOf(GOALS, p.goal),
  },
  {
    id: 'goal_weight',
    when: ({ profile: p, now }) => WEIGHT_GOALS.includes(p.goal) && (currentAge(p, now) ?? 0) >= 18,
    ask: ({ profile: p }) => (p.goal === 'fat_loss'
      ? 'Good. Is there a weight you’d like to get down to? Skip it if you go by the mirror.'
      : 'Love it. Is there a weight you’d like to grow into? Skip it if you go by the mirror.'),
    answer: ({ profile: p }) => (p.goal_weight === null ? null : `${p.goal_weight} ${p.goal_weight_unit ?? p.unit}`),
  },
  {
    id: 'experience',
    ask: () => 'How long have you been lifting?',
    answer: ({ profile: p }) => labelOf(EXPERIENCE, p.experience),
  },
  {
    id: 'training_days',
    ask: () => 'How many days a week can you really train? Pick the number you’d hit on a busy week.',
    answer: ({ profile: p }) => (p.training_days === null ? null : `${p.training_days} ${p.training_days === 1 ? 'day' : 'days'} a week`),
  },
  {
    id: 'equipment',
    ask: ({ profile: p }) => (p.training_days !== null ? `${p.training_days} it is. What do you have to train with?` : 'What do you have to train with?'),
    answer: ({ profile: p }) => labelOf(EQUIPMENT_ACCESS, p.equipment),
  },
  {
    id: 'activity',
    ask: () => 'Outside the gym, what does a normal day look like?',
    answer: ({ profile: p }) => labelOf(ACTIVITY, p.activity),
  },
  {
    id: 'injuries',
    ask: () => 'Anything hurt, or any old injuries I should work around? I’m not a doctor, but I can keep it in mind.',
    answer: ({ profile: p }) => list(p.injuries, p.injury_notes, 'Nothing, I’m good'),
  },
  {
    id: 'diet',
    ask: ({ profile: p }) => `${p.injuries?.length ? 'Noted, we’ll be smart about that. ' : ''}Let’s talk food. How do you eat?`,
    answer: ({ profile: p }) => labelOf(DIETS, p.diet),
  },
  {
    id: 'allergies',
    ask: () => 'Any allergies, or foods you won’t touch?',
    answer: ({ profile: p }) => list(p.allergies, p.food_notes, 'None'),
  },
  {
    id: 'contact',
    ask: () => 'Last one. What’s your email and number? They’re for your profile and stay on this phone. I won’t message you, and you can skip this.',
    answer: ({ profile: p }) => [p.email, p.phone].filter(Boolean).join(', ') || null,
  },
  {
    id: 'done', required: true,
    ask: (c) => `That’s everything${c.profile.name === DEFAULT_NAME ? '' : `, ${c.profile.name}`}. ${picksProgram(c)
      ? 'Here’s where I’d start you. You can change it any time.'
      : 'Your program stays exactly as it is. You can change any answer under More, Your profile.'}`,
    answer: () => null,
  },
]

/** A first-time user with no history picks a starting program at the end. Nobody else's program is touched. */
export function picksProgram(c: Pick<InterviewContext, 'workouts' | 'profile'>): boolean {
  return c.workouts === 0 && c.profile.interview_done_at === null
}

const applies = (c: InterviewContext) => (s: Step) => !s.when || s.when(c)

/** The question to show now. Falls back to the start if the saved step is unknown or no longer applies. */
export function currentStep(c: InterviewContext): Step {
  const i = STEPS.findIndex((s) => s.id === c.profile.interview_step)
  return STEPS.slice(Math.max(i, 0)).find(applies(c))!
}

/** Everything already asked, oldest first. */
export function transcript(c: InterviewContext): { id: StepId; ask: string; answer: string }[] {
  const at = STEPS.indexOf(currentStep(c))
  return STEPS.slice(0, at).filter(applies(c)).map((s) => ({ id: s.id, ask: s.ask(c), answer: s.answer(c) ?? 'Skipped' }))
}

export function stepAfter(id: StepId, c: InterviewContext): StepId {
  const i = STEPS.findIndex((s) => s.id === id)
  return (STEPS.slice(i + 1).find(applies(c)) ?? STEPS[STEPS.length - 1]).id
}

export function stepBefore(id: StepId, c: InterviewContext): StepId | null {
  const i = STEPS.findIndex((s) => s.id === id)
  return STEPS.slice(0, i).reverse().find(applies(c))?.id ?? null
}

/** 0–1, for the progress bar. */
export function progress(c: InterviewContext): number {
  const steps = STEPS.filter(applies(c))
  return steps.indexOf(currentStep(c)) / (steps.length - 1)
}

/** Changing the goal drops a goal weight that belonged to the old one. */
export function goalChange(goal: Goal, p: Pick<Profile, 'goal'>): Partial<ProfileDetails> {
  return goal === p.goal ? { goal } : { goal, goal_weight: null, goal_weight_unit: null }
}

/** Starting program for someone with no history: full body for newer lifters or few days, PPL/UL otherwise. */
export function suggestedProgram(p: Pick<Profile, 'experience' | 'training_days'>): 'full_body' | 'ppl_ul' {
  return p.experience === 'beginner' || p.experience === null || (p.training_days !== null && p.training_days <= 3) ? 'full_body' : 'ppl_ul'
}
