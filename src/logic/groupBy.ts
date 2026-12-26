/** Map.groupBy, which iPhones older than iOS 17.4 don't have. */
export function groupBy<T, K>(items: readonly T[], key: (t: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>()
  for (const it of items) { const k = key(it); const list = m.get(k); if (list) list.push(it); else m.set(k, [it]) }
  return m
}
