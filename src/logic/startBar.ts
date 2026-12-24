// The numbers behind the bar on the Train home: plates, title size, and when letting go still starts.

export interface Plate { sets: number; done: boolean }

/** One plate per exercise. Past this many they would leave no room to slide. */
export const MAX_PLATES = 10

/** Plate height in px: more sets, taller plate. */
export const plateHeight = (sets: number) => Math.min(118, 40 + Math.max(1, sets) * 26)

/** Does letting go here still load the plate? `speed` in px per ms, to the right. */
export function releaseStarts(x: number, end: number, speed: number): boolean {
  if (end <= 0) return false
  return x > end * 0.6 || (speed > 0.45 && x > end * 0.12)
}

/** Type size for the day's name, so that a long one still fits a small phone. */
export function titleSize(title: string): string {
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length))
  if (title.length <= 5) return 'min(26vw, 6.5rem)'
  if (title.length <= 9) return 'min(16vw, 4rem)'
  return longest > 12 ? 'min(9vw, 2.25rem)' : 'min(11vw, 2.75rem)'
}
