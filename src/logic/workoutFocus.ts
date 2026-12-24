// Which exercise and set the workout screen is on.
export interface FocusSet { id: number; completed: boolean }
export interface FocusExercise { id: number; sets: readonly FocusSet[] }

const isOpen = (e: FocusExercise) => e.sets.some((s) => !s.completed)

/** The exercise the user picked, or the first with sets left to do, or the last one. */
export function currentExercise<T extends FocusExercise>(items: readonly T[], picked: number | null): T | undefined {
  return items.find((i) => i.id === picked) ?? items.find(isOpen) ?? items.at(-1)
}

/** The set the user picked, or the first one not saved yet, or the last one. */
export function currentSet<T extends FocusSet>(sets: readonly T[], picked: number | null): T | undefined {
  return sets.find((s) => s.id === picked) ?? sets.find((s) => !s.completed) ?? sets.at(-1)
}

/** Next unsaved set after `id`, wrapping round to ones that were skipped. */
export function openSetAfter<T extends FocusSet>(sets: readonly T[], id: number): T | undefined {
  const at = sets.findIndex((s) => s.id === id)
  return [...sets.slice(at + 1), ...sets.slice(0, Math.max(0, at))].find((s) => !s.completed)
}

/** Next exercise with sets left, wrapping round to ones that were skipped. */
export function openExerciseAfter<T extends FocusExercise>(items: readonly T[], id: number): T | undefined {
  const at = items.findIndex((i) => i.id === id)
  return [...items.slice(at + 1), ...items.slice(0, Math.max(0, at))].find(isOpen)
}
