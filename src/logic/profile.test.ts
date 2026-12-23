import { describe, expect, it } from 'vitest'
import { cmToFtIn, currentAge, fmtHeight, ftInToCm, goalTooLow, parseAge, parseWeight, validEmail, validPhone } from './profile'

describe('profile helpers', () => {
  it('keeps age current as years pass', () => {
    const p = { age: 21, age_at: new Date(2026, 11, 23).getTime() }
    expect(currentAge(p, new Date(2026, 11, 24).getTime())).toBe(21)
    expect(currentAge(p, new Date(2027, 11, 22).getTime())).toBe(21)
    expect(currentAge(p, new Date(2027, 11, 23).getTime())).toBe(22)
    expect(currentAge({ age: null, age_at: null }, 0)).toBeNull()
  })
  it('round-trips every height in feet and inches', () => {
    for (let ft = 4; ft <= 7; ft++) for (let inch = 0; inch < 12; inch++) expect(cmToFtIn(ftInToCm(ft, inch))).toEqual({ ft, inch })
    expect(fmtHeight(180, 'kg')).toBe('180 cm')
  })
  it('rejects numbers that cannot be right', () => {
    expect(parseAge('12')).toBeNull(); expect(parseAge('13')).toBe(13); expect(parseAge('20.5')).toBeNull(); expect(parseAge('abc')).toBeNull()
    expect(parseWeight('82,5', 'kg')).toBe(82.5); expect(parseWeight('20', 'lb')).toBeNull(); expect(parseWeight('1e3', 'lb')).toBeNull()
  })
  it('checks contact details loosely', () => {
    expect(validEmail('a@example.com')).toBe(true); expect(validEmail('a@example')).toBe(false)
    expect(validPhone('(555) 010-0199')).toBe(true); expect(validPhone('12')).toBe(false); expect(validPhone('call me')).toBe(false)
  })
  it('refuses goal weights under a healthy BMI', () => {
    expect(goalTooLow(120, 'lb', 183)).toBe(true); expect(goalTooLow(170, 'lb', 183)).toBe(false); expect(goalTooLow(120, 'lb', null)).toBe(false)
  })
})
