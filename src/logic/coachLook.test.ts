import { describe, expect, it } from 'vitest'
import { COACH_PARTS } from '../components/coachParts'
import type { CoachLook } from '../db/types'
import { BEARDS, BUILDS, coachColors, coachImage, coachLayers, DEFAULT_LOOK, FACES, HAIRS, randomLook, readLook } from './coachLook'

describe('coach look', () => {
  it('uses the default until someone designs their own', () => {
    expect(readLook(null)).toEqual(DEFAULT_LOOK)
    expect(readLook(undefined)).toEqual(DEFAULT_LOOK)
  })

  it('keeps saved choices and replaces only what it does not know', () => {
    const saved = { hair: 'mohawk', shirt: 'red', glasses: true } as unknown as Partial<CoachLook>
    expect(readLook(saved)).toEqual({ ...DEFAULT_LOOK, shirt: 'red', glasses: true })
  })

  it('has a drawing for every choice, except the ones that mean nothing there', () => {
    for (const { value } of BUILDS) expect(COACH_PARTS).toHaveProperty(`body_${value}`)
    for (const { value } of FACES) expect(COACH_PARTS).toHaveProperty(`face_${value}`)
    for (const { value } of HAIRS) if (value !== 'bald') expect(COACH_PARTS).toHaveProperty(`hair_${value}`)
    for (const { value } of BEARDS) if (value !== 'none') expect(COACH_PARTS).toHaveProperty(`beard_${value}`)
  })

  it('has a color for every role in the drawings', () => {
    const colors = coachColors(DEFAULT_LOOK)
    for (const part of Object.values(COACH_PARTS)) for (const role of new Set(part.join('').replaceAll('.', ''))) expect(colors[role]).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('draws long hair behind the head and glasses on top', () => {
    expect(coachLayers({ ...DEFAULT_LOOK, hair: 'long', beard: 'full', glasses: true }))
      .toEqual(['body_jacked', 'back_long', 'face_strong', 'beard_full', 'hair_long', 'glasses'])
    expect(coachLayers({ ...DEFAULT_LOOK, hair: 'bald' })).toEqual(['body_jacked', 'face_strong'])
  })

  it('makes a different picture for each change', () => {
    const looks = [DEFAULT_LOOK, { ...DEFAULT_LOOK, skin: 'tone6' }, { ...DEFAULT_LOOK, hair: 'afro' }, { ...DEFAULT_LOOK, shirt: 'blue' }] as CoachLook[]
    expect(new Set(looks.map((l) => coachImage(l, 'face'))).size).toBe(looks.length)
  })

  it('surprise looks are always valid', () => {
    for (const r of [0, 0.29, 0.5, 0.999]) { const look = randomLook(() => r); expect(readLook(look)).toEqual(look) }
  })
})
