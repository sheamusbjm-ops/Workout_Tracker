import { describe, expect, it } from 'vitest'
import { coachTips } from './coach'
import type { WorkoutReview } from '../db/types'

const now = new Date(2026, 11, 20, 12).getTime()
const day = 86_400_000
const review = (o: Partial<WorkoutReview> = {}, daysAgo = 1) => ({
  workout_id: daysAgo, profile_id: 1, created_at: now - daysAgo * day, started_at: now - daysAgo * day,
  effort: 7, energy: 3, sleep: null, fuel: null, protein: null, crowd: null, pain: null, lift_feel: {}, notes: '', ...o,
})
const names = new Map([[5, 'Bench Press']])
const ids = (r: ReturnType<typeof coachTips>) => r.map((t) => t.id)

describe('coachTips', () => {
  it('flags a lift that hurt, first', () => {
    const tips = coachTips({ reviews: [review({ lift_feel: { 5: 'pain' }, sleep: 'lt5' }), review({ sleep: '5-6' }, 3)], exerciseNames: names, now })
    expect(tips[0].id).toBe('pain-5')
    expect(tips[0].title).toContain('Bench Press')
    expect(ids(tips)).toContain('sleep')
  })
  it('suggests adding load after two easy sessions', () => {
    const tips = coachTips({ reviews: [review({ lift_feel: { 5: 'easy' } }), review({ lift_feel: { 5: 'easy' } }, 3)], exerciseNames: names, now })
    expect(ids(tips)).toEqual(['easy-5'])
  })
  it('ignores check-ins older than three weeks', () => {
    expect(coachTips({ reviews: [review({ sleep: 'lt5' }, 30), review({ sleep: 'lt5' }, 32)], exerciseNames: names, now })).toEqual([])
  })
  it('praises a good session when nothing needs fixing', () => {
    expect(ids(coachTips({ reviews: [review({ energy: 5, effort: 8 })], exerciseNames: names, now }))).toEqual(['good'])
  })
  it('points at a quieter time when the gym is packed', () => {
    const tips = coachTips({ reviews: [review({ crowd: 'packed' }), review({ crowd: 'packed' }, 2), review({ crowd: 'empty', }, 4)], exerciseNames: names, now })
    expect(tips.find((t) => t.id === 'crowd')?.body).toMatch(/quiet when you went around 12 PM/)
  })
})
