export interface Searchable {
  name: string
  name_key: string
  primary_muscle: string
  secondary_muscles: string[]
}

/**
 * Case-insensitive search where every word of the query must appear in the name
 * ("curl ham" finds "Hammer Curl (Cable)"). Optional muscle filter matches primary or secondary.
 */
export function filterExercises<T extends Searchable>(items: readonly T[], query: string, muscle: string | null): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return items.filter(
    (e) =>
      words.every((w) => e.name_key.includes(w)) &&
      (!muscle || e.primary_muscle === muscle || e.secondary_muscles.includes(muscle)),
  )
}
