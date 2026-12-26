import { describe, expect, it } from 'vitest'
import { featuresLabel, fitsSearch, readWhole, restLabel, soundsLabel } from './settingsList'

describe('fitsSearch', () => {
  const timer = { name: 'Rest timer', words: 'seconds minutes break' }
  it('finds a setting by its name or its other words', () => {
    expect(fitsSearch(timer, 'TIMER')).toBe(true)
    expect(fitsSearch(timer, 'sec')).toBe(true)
    expect(fitsSearch(timer, 'backup')).toBe(false)
  })
  it('needs every word, in any order, and ignores extra spaces', () => {
    expect(fitsSearch(timer, '  minutes  rest ')).toBe(true)
    expect(fitsSearch(timer, 'rest backup')).toBe(false)
  })
  it('shows everything before anything is typed', () => {
    expect(fitsSearch(timer, '')).toBe(true)
    expect(fitsSearch(timer, '   ')).toBe(true)
  })
})

describe('row values', () => {
  it('writes rest as minutes and seconds', () => {
    expect([15, 60, 125, 600].map(restLabel)).toEqual(['0:15', '1:00', '2:05', '10:00'])
  })
  it('names which sounds are on', () => {
    const label = (restSound: boolean, setSound: boolean) => soundsLabel({ restSound, setSound })
    expect([label(true, true), label(true, false), label(false, true), label(false, false)]).toEqual(['On', 'Rest only', 'Sets only', 'Off'])
  })
  it('names what is turned off', () => {
    const label = (showGym: boolean, showCoach: boolean) => featuresLabel({ showGym, showCoach })
    expect([label(true, true), label(false, true), label(true, false), label(false, false)]).toEqual(['Everything on', 'My Gym off', 'Coach off', 'Both off'])
  })
})

describe('readWhole', () => {
  it('takes whole numbers within the limits', () => {
    expect(readWhole(' 90 ', 15, 600)).toBe(90)
    expect(readWhole('15', 15, 600)).toBe(15)
    expect(readWhole('600', 15, 600)).toBe(600)
  })
  it('refuses the rest instead of changing it', () => {
    for (const bad of ['', '14', '601', '90.5', '-90', '1e2', 'abc']) expect(readWhole(bad, 15, 600)).toBeNull()
  })
})
