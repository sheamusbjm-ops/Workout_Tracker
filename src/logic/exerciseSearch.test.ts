import { describe, expect, it } from 'vitest'
import { filterExercises } from './exerciseSearch'

const items = [
  { name: 'Hammer Curl (Cable)', name_key: 'hammer curl (cable)', primary_muscle: 'biceps', secondary_muscles: ['forearms'] },
  { name: 'Triceps Pushdown', name_key: 'triceps pushdown', primary_muscle: 'triceps', secondary_muscles: [] },
  { name: 'Bench Press (Barbell)', name_key: 'bench press (barbell)', primary_muscle: 'chest', secondary_muscles: ['triceps'] },
]

describe('filterExercises', () => {
  it('matches all words in any order, ignoring case', () => {
    expect(filterExercises(items, 'CURL ham', null).map((e) => e.name)).toEqual(['Hammer Curl (Cable)'])
  })
  it('filters by primary or secondary muscle', () => {
    expect(filterExercises(items, '', 'triceps').map((e) => e.name)).toEqual(['Triceps Pushdown', 'Bench Press (Barbell)'])
  })
  it('returns everything for an empty query', () => {
    expect(filterExercises(items, '  ', null)).toHaveLength(3)
  })
})
