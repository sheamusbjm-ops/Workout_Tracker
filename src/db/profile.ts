import { useLiveQuery } from 'dexie-react-hooks'
import { db as defaultDb, type WorkoutDB } from './db'
import { withProfileDefaults } from './profileDefaults'
import type { Profile } from './types'

const KEY = 'activeProfileId'

/** The person this app belongs to (falls back to the first profile). */
export async function getActiveProfile(db: WorkoutDB = defaultDb): Promise<Profile | undefined> {
  const id = (await db.settings.get(KEY))?.value
  const p = (typeof id === 'number' ? await db.profiles.get(id) : undefined) ?? await db.profiles.orderBy('id').first()
  return p && withProfileDefaults(p)
}

export async function setActiveProfile(id: number, db: WorkoutDB = defaultDb) {
  await db.settings.put({ key: KEY, value: id })
}

export function useActiveProfile(): Profile | undefined {
  return useLiveQuery(() => getActiveProfile(), [])
}

/** Profiles left over from when the app held several lifters. Kept until the user decides. */
export async function otherProfiles(db: WorkoutDB = defaultDb) {
  const me = await getActiveProfile(db)
  const others = (await db.profiles.toArray()).filter((p) => p.id !== me?.id)
  return Promise.all(others.map(async (p) => ({
    id: p.id, name: p.name, workouts: await db.workouts.where('profile_id').equals(p.id).count(),
  })))
}
