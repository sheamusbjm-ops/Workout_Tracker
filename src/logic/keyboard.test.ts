import { describe, expect, it } from 'vitest'
import { keyboardLift } from './keyboard'

describe('keyboardLift', () => {
  it('lifts by what the keyboard hides', () => {
    expect(keyboardLift(844, { offsetTop: 0, height: 508, scale: 1 })).toBe(336)
  })
  it('counts what the phone already scrolled into view itself', () => {
    expect(keyboardLift(844, { offsetTop: 200, height: 508, scale: 1 })).toBe(136)
    expect(keyboardLift(844, { offsetTop: 336, height: 508, scale: 1 })).toBe(0)
  })
  it('stays put without a keyboard, for sliding browser bars and when zoomed in', () => {
    expect(keyboardLift(844, { offsetTop: 0, height: 844, scale: 1 })).toBe(0)
    expect(keyboardLift(844, { offsetTop: 0, height: 784, scale: 1 })).toBe(0)
    expect(keyboardLift(844, { offsetTop: 0, height: 422, scale: 2 })).toBe(0)
  })
})
