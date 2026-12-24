import { expect, it } from 'vitest'
import { initials, readyLine, sinceTile } from './home'

const m = (name: string, recovery = 100) => ({ name, recovery })

it('says whether the day is recovered', () => {
  expect(readyLine([])).toBe('')
  expect(readyLine([m('Chest')])).toBe('Chest is ready.')
  expect(readyLine([m('Quads', 70)])).toBe('Quads are ready.')
  expect(readyLine([m('Chest'), m('Front delts'), m('Triceps')])).toBe('Chest, front delts and triceps are ready.')
  expect(readyLine([m('A'), m('B'), m('C'), m('D')])).toBe('Everything this day hits is recovered.')
  expect(readyLine([m('Chest'), m('Triceps', 69)])).toBe('Still recovering: Triceps 69%')
})

it('says how long since the last workout', () => {
  expect(sinceTile(null)).toEqual({ value: '–', label: 'since last workout' })
  expect(sinceTile('today')).toEqual({ value: 'Today', label: 'last workout' })
  expect(sinceTile('yesterday').value).toBe('1 day')
  expect(sinceTile('12 days ago').value).toBe('12 days')
})

it('shortens names without a drawing', () => {
  expect(initials('Bench Press (Barbell)')).toBe('BP')
  expect(initials('Plank')).toBe('P')
})
