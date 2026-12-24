// The wardrobe: whole outfits for the player. Some are there from the start, the rest come with things already earned in My Gym.
// An outfit is a shirt with a headband and shoes. Face, hair and build never change with it, and none of it affects training.
import type { Look } from '../db/types'
import { BADGES, type BadgeId } from './badges'
import { STAGES } from './gym'

export interface Kit {
  id: string
  name: string
  shirt: Look['shirt']
  band: Look['band']
  /** what it comes with; missing = everyone has it */
  badge?: BadgeId
  /** an index in STAGES */
  stage?: number
}

export const KITS: readonly Kit[] = [
  { id: 'classic', name: 'Classic', shirt: 'red', band: 'red' },
  { id: 'court', name: 'Court', shirt: 'blue', band: 'white' },
  { id: 'blackout', name: 'Blackout', shirt: 'black', band: 'black' },
  { id: 'explorer', name: 'Explorer', shirt: 'sky', band: 'white', badge: 'first' },
  { id: 'record', name: 'Record breaker', shirt: 'crimson', band: 'gold', badge: 'pr' },
  { id: 'roll', name: 'On a roll', shirt: 'orange', band: 'black', badge: 'streak' },
  { id: 'regular', name: 'Regular', shirt: 'navy', band: 'white', stage: 1 },
  { id: 'athlete', name: 'Athlete', shirt: 'ash', band: 'red', stage: 2 },
  { id: 'beast', name: 'Beast', shirt: 'onyx', band: 'gold', stage: 3 },
]

/** Workouts paid and badges earned never go down, so an outfit that is yours stays yours. */
export const kitEarned = (kit: Kit, has: { workouts: number; badges: readonly BadgeId[] }) =>
  (!kit.badge || has.badges.includes(kit.badge)) && (kit.stage === undefined || has.workouts >= STAGES[kit.stage].at)

export const kitHow = (kit: Kit) => (kit.badge ? `Earn the ${BADGES.find((b) => b.id === kit.badge)!.name} badge`
  : kit.stage !== undefined ? `Finish ${STAGES[kit.stage].at} workouts` : 'Yours from the start')

export const wear = (look: Look, kit: Kit): Look => ({ ...look, shirt: kit.shirt, band: kit.band })
export const wornKit = (look: Look) => KITS.find((k) => k.shirt === look.shirt && k.band === look.band)

/** Outfits that came with what was just earned. */
export function newKits(now: { workouts: number; badges: readonly BadgeId[] }, news: { workouts: number; badges: readonly BadgeId[] }): Kit[] {
  const before = { workouts: now.workouts - news.workouts, badges: now.badges.filter((b) => !news.badges.includes(b)) }
  return KITS.filter((k) => kitEarned(k, now) && !kitEarned(k, before))
}
