// One interface for whatever writes SHEA's replies. The built-in rules implement it; so does the AI.
import type { ChangeProposal, CoachLink } from '../db/types'
import { isMinor, type CoachSnapshot } from './coachData'
import { carefulFoodReply, minorWeightReply, safetyReply } from './coachSafety'

export interface CoachReply {
  text: string
  links: CoachLink[]
  /** short follow-ups the user can tap */
  chips: string[]
  topic: string | null
  /** a routine change to offer; the user decides */
  proposal: ChangeProposal | null
}

export interface CoachTurn { role: 'user' | 'coach'; text: string }

export interface CoachRequest {
  text: string
  snapshot: CoachSnapshot
  /** earlier turns, oldest first, without the new message */
  history: readonly CoachTurn[]
  lastTopic: string | null
}

export interface CoachEngine {
  id: string
  reply(req: CoachRequest): Promise<CoachReply>
}

/** Why the AI didn't answer. `limit` = the day's free allowance is used up. */
export type EngineFailure = 'offline' | 'limit' | 'error'
export class EngineError extends Error {
  readonly reason: EngineFailure
  constructor(reason: EngineFailure) { super(reason); this.reason = reason }
}

export interface CoachAnswer { reply: CoachReply; engine: string; failure: EngineFailure | null }

/** Safety first, then the preferred engine, then the fallback if that one can't answer. */
export async function answer(req: CoachRequest, preferred: CoachEngine, fallback: CoachEngine): Promise<CoachAnswer> {
  const safe = safetyReply(req.text) ?? minorWeightReply(req.text, isMinor(req.snapshot.profile))
    ?? carefulFoodReply(req.text, req.snapshot.food?.careful ?? false)
  if (safe) return { reply: safe, engine: 'safety', failure: null }
  try {
    return { reply: await preferred.reply(req), engine: preferred.id, failure: null }
  } catch (e) {
    if (preferred.id === fallback.id) throw e
    return {
      reply: await fallback.reply(req), engine: fallback.id,
      failure: e instanceof EngineError ? e.reason : 'error',
    }
  }
}

/** Turns an engine may see. Messages that got a safety reply stay on the phone, with that reply. */
export function shareableTurns(messages: readonly (CoachTurn & { engine: string | null })[]): CoachTurn[] {
  return messages.filter((m, i) => m.engine !== 'safety' && !(m.role === 'user' && messages[i + 1]?.engine === 'safety'))
    .map(({ role, text }) => ({ role, text }))
}
