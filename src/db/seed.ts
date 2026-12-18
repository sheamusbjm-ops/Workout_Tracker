import { type WorkoutDB } from './db'

export const PPL_UL_DAYS = ['Push', 'Pull', 'Legs', 'Upper', 'Lower'] as const

/** Create the default profile and PPL/UL split on first run. Safe to call repeatedly. */
export async function ensureSeeded(db: WorkoutDB): Promise<void> {
  await db.transaction('rw', db.profiles, db.splits, db.split_days, async () => {
    if ((await db.profiles.count()) > 0) return
    const splitId = await db.splits.add({ name: 'PPL / UL' })
    await db.split_days.bulkAdd(
      PPL_UL_DAYS.map((label, position) => ({ split_id: splitId, position, label })),
    )
    await db.profiles.add({ name: 'Me', unit: 'lb', split_id: splitId })
  })
}
