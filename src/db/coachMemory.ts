// Saves what SHEA remembers from chat. Kept with the settings, so backups carry it and no database change is needed.
import { db as defaultDb, type WorkoutDB } from './db'
import { getSettings, setSetting } from './settings'
import { notice, remember } from '../logic/coachMemory'

/** Reads one message and keeps any new facts. Returns the new ones, to show the person. */
export async function keepInMind(message: string, db: WorkoutDB = defaultDb, now = Date.now()): Promise<string[]> {
  const found = notice(message, now)
  if (found.length === 0) return []
  return db.transaction('rw', db.settings, async () => {
    const { list, added } = remember((await getSettings(db)).coachMemory, found)
    if (added.length > 0) await setSetting('coachMemory', list, db)
    return added.map((m) => m.text)
  })
}

export async function forget(text: string, db: WorkoutDB = defaultDb) {
  await db.transaction('rw', db.settings, async () => setSetting('coachMemory', (await getSettings(db)).coachMemory.filter((m) => m.text !== text), db))
}

export const forgetAll = (db: WorkoutDB = defaultDb) => setSetting('coachMemory', [], db)
