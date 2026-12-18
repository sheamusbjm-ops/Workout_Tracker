/** Move item at index `from` by `delta` (-1 up, +1 down). Returns a new array; out-of-range moves are no-ops. */
export function move<T>(items: readonly T[], from: number, delta: number): T[] {
  const to = from + delta
  const out = [...items]
  if (from < 0 || from >= items.length || to < 0 || to >= items.length) return out
  const [item] = out.splice(from, 1)
  out.splice(to, 0, item)
  return out
}

/** Assign position = index for each item, returning only those whose position changed. */
export function renumber<T extends { position: number }>(items: readonly T[]): T[] {
  return items
    .map((item, position) => ({ item, position }))
    .filter(({ item, position }) => item.position !== position)
    .map(({ item, position }) => ({ ...item, position }))
}
