import { describe, expect, it } from 'vitest'
import { withProfileDefaults } from '../db/profileDefaults'
import type { Profile } from '../db/types'
import { currentStep, goalChange, picksProgram, progress, stepAfter, stepBefore, STEPS, suggestedProgram, transcript, type InterviewContext } from './interview'

const now = Date.UTC(2026, 11, 23)
const ctx = (p: Partial<Profile> = {}, rest: Partial<InterviewContext> = {}): InterviewContext =>
  ({ profile: { ...withProfileDefaults({ id: 1, name: 'Me', unit: 'lb', split_id: 1 }), ...p }, weight: null, workouts: 0, gym: true, now, ...rest })

describe('interview', () => {
  it('starts with creating the player and reaches the end', () => {
    const c = ctx({ age: 30, age_at: now, goal: 'muscle' })
    expect(currentStep(c).id).toBe('player')
    let id = currentStep(c).id
    const seen = [id]
    while (id !== 'done') { id = stepAfter(id, c); seen.push(id) }
    expect(seen).toEqual(STEPS.map((s) => s.id))
    expect(stepAfter('done', c)).toBe('done')
  })

  it('leaves the player out when My Gym is off, and still says hello', () => {
    const c = ctx({}, { gym: false })
    expect(currentStep(c).id).toBe('name')
    expect(currentStep(c).ask(c)).toMatch(/^Hey, I’m SHEA/)
    expect(stepBefore('name', c)).toBeNull()
    expect(currentStep(ctx({ interview_step: 'player' }, { gym: false })).id).toBe('name')
    expect(progress(c)).toBe(0)
  })

  it('resumes where it stopped and shows skipped answers', () => {
    const c = ctx({ name: 'Alex', interview_step: 'sex', height_cm: 180 }, { weight: { weight: 175, unit: 'lb' } })
    expect(currentStep(c).id).toBe('sex')
    expect(transcript(c).map((t) => t.answer)).toEqual(['Skipped', 'Alex', 'Skipped', '5′11″, 175 lb'])
    expect(progress(c)).toBeGreaterThan(0)
  })

  it('starts over when the saved question is unknown', () => {
    expect(currentStep(ctx({ interview_step: 'gone' })).id).toBe('player')
  })

  it('asks for a goal weight only for adults with a weight goal', () => {
    const adult = { age: 30, age_at: now }
    expect(stepAfter('goal', ctx({ ...adult, goal: 'fat_loss' }))).toBe('goal_weight')
    expect(stepAfter('goal', ctx({ ...adult, goal: 'strength' }))).toBe('experience')
    expect(stepAfter('goal', ctx({ age: 16, age_at: now, goal: 'fat_loss' }))).toBe('experience')
    expect(stepAfter('goal', ctx({ goal: 'fat_loss' }))).toBe('experience')
    expect(stepBefore('experience', ctx({ ...adult, goal: 'strength' }))).toBe('goal')
    expect(stepBefore('player', ctx())).toBeNull()
  })

  it('tells "none" apart from "not answered"', () => {
    const answers = (p: Partial<Profile>) => Object.fromEntries(transcript(ctx({ ...p, interview_step: 'done' })).map((t) => [t.id, t.answer]))
    expect(answers({}).injuries).toBe('Skipped')
    expect(answers({ injuries: [], allergies: [] })).toMatchObject({ injuries: 'Nothing, I’m good', allergies: 'None' })
    expect(answers({ injuries: ['Knee'], injury_notes: 'left side' }).injuries).toBe('Knee, left side')
  })

  it('drops the old goal weight only when the goal changes', () => {
    expect(goalChange('muscle', { goal: 'fat_loss' })).toEqual({ goal: 'muscle', goal_weight: null, goal_weight_unit: null })
    expect(goalChange('muscle', { goal: 'muscle' })).toEqual({ goal: 'muscle' })
  })

  it('offers a program only to a new user with no history', () => {
    expect(picksProgram(ctx())).toBe(true)
    expect(picksProgram(ctx({}, { workouts: 66 }))).toBe(false)
    expect(picksProgram(ctx({ interview_done_at: 1 }))).toBe(false)
    expect(suggestedProgram({ experience: 'advanced', training_days: 5 })).toBe('ppl_ul')
    expect(suggestedProgram({ experience: 'advanced', training_days: 3 })).toBe('full_body')
    expect(suggestedProgram({ experience: null, training_days: null })).toBe('full_body')
  })
})
