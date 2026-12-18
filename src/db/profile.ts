import { useLiveQuery } from 'dexie-react-hooks'
import { db as defaultDb, type WorkoutDB } from './db'
import type { Profile } from './types'

const KEY = 'activeProfileId'

/** The profile currently logging on this device (falls back to the first one). */
export async function getActiveProfile(db: WorkoutDB = defaultDb): Promise<Profile | undefined> {
  const id = (await db.settings.get(KEY))?.value
  return (typeof id === 'number' ? await db.profiles.get(id) : undefined) ?? db.profiles.orderBy('id').first()
}

export async function setActiveProfile(id: number, db: WorkoutDB = defaultDb) {
  await db.settings.put({ key: KEY, value: id })
}

export function useActiveProfile(): Profile | undefined {
  return useLiveQuery(() => getActiveProfile(), [])
}
