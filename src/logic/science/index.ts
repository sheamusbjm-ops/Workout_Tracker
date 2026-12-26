import { RECOVERY } from './recovery'
import { FOOD } from './food'
import { HEALTH } from './health'
import { START } from './start'
import { TECHNIQUE } from './technique'
import { TRAINING } from './training'
import type { Note } from './types'

export type { Note } from './types'
export { PAIN_AREAS } from './health'
export { SOURCES } from './sources'
export const NOTES: readonly Note[] = [...START, ...TECHNIQUE, ...TRAINING, ...RECOVERY, ...FOOD, ...HEALTH]
export const noteById = new Map(NOTES.map((n) => [n.id, n]))
