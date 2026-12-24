import { expect, it } from 'vitest'
import { readyLine, weekLine } from './home'

const m = (name: string, recovery = 100) => ({ name, recovery })

it('says whether the day is recovered', () => {
  expect(readyLine([])).toBe('')
  expect(readyLine([m('Chest')])).toBe('Chest is ready.')
  expect(readyLine([m('Quads', 70)])).toBe('Quads are ready.')
  expect(readyLine([m('Chest'), m('Front delts'), m('Triceps')])).toBe('Chest, front delts and triceps are ready.')
  expect(readyLine([m('A'), m('B'), m('C'), m('D')])).toBe('Everything this day hits is recovered.')
  expect(readyLine([m('Chest'), m('Triceps', 69)])).toBe('Still recovering: Triceps 69%')
})

it('sums up the week', () => {
  expect(weekLine(2, 4, { title: 'Legs', ago: 'yesterday' })).toBe('2 of 4 workouts this week. Last one was Legs, yesterday.')
  expect(weekLine(1, null, null)).toBe('1 workout this week.')
  expect(weekLine(0, 1, null)).toBe('0 of 1 workout this week.')
})
