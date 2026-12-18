export interface RestTimerState {
  /** epoch ms when rest ends */
  endsAt: number
  /** total seconds, for the progress bar */
  total: number
}

export function startRest(now: number, seconds: number): RestTimerState {
  return { endsAt: now + seconds * 1000, total: seconds }
}

export function remainingSeconds(state: RestTimerState, now: number): number {
  return Math.max(0, Math.ceil((state.endsAt - now) / 1000))
}

export function adjustRest(state: RestTimerState, now: number, deltaSeconds: number): RestTimerState {
  const endsAt = Math.max(now, state.endsAt + deltaSeconds * 1000)
  return { endsAt, total: Math.max(1, state.total + deltaSeconds) }
}

export function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
