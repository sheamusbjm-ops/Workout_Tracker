export interface RotationDay {
  id: number
  position: number
}

/**
 * The next day in the rotation after the last completed one, regardless of calendar.
 * Missing a day never skips a session. With no history (or an unknown last day) start at the first day.
 */
export function nextSplitDay<T extends RotationDay>(
  days: readonly T[],
  lastCompletedDayId: number | null | undefined,
): T | null {
  if (days.length === 0) return null
  const ordered = [...days].sort((a, b) => a.position - b.position)
  const i = ordered.findIndex((d) => d.id === lastCompletedDayId)
  return ordered[i === -1 ? 0 : (i + 1) % ordered.length]
}
