import type { EntityTable, IDType } from 'dexie'

/**
 * Rows whose `index` is one of `ids`. Looking up many ids steps through storage row by row, which takes seconds with a
 * long history. Ids handed out together sit together, so reading the whole stretch at once and keeping the matches is
 * far faster. Ids that are few or far apart are still looked up one by one. Both ways give the same rows in the same order.
 */
export async function readMany<T extends { id: number }, K extends keyof T & string>(
  table: EntityTable<T, 'id'>, index: K, ids: readonly number[],
): Promise<T[]> {
  if (ids.length === 0) return []
  let low = Infinity, high = -Infinity
  for (const id of ids) { if (id < low) low = id; if (id > high) high = id }
  if (ids.length < 20 || high - low > ids.length * 10) return table.where(index).anyOf(ids as IDType<T, 'id'>[]).toArray()
  const wanted = new Set(ids)
  return (await table.where(index).between(low, high, true, true).toArray()).filter((row) => wanted.has(row[index] as number))
}
