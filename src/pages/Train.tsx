import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { nextSplitDay } from '../logic/nextSession'
import { Page } from '../components/Page'

export function Train() {
  const next = useLiveQuery(async () => {
    const profile = await db.profiles.toCollection().first()
    if (!profile?.split_id) return null
    const days = await db.split_days.where('split_id').equals(profile.split_id).toArray()
    const last = await db.workouts
      .where('[profile_id+started_at]')
      .between([profile.id, -Infinity], [profile.id, Infinity])
      .reverse()
      .filter((w) => w.ended_at !== null && w.split_day_id !== null)
      .first()
    return nextSplitDay(
      days,
      last?.split_day_id,
    )
  })

  return (
    <Page title="Train">
      <button
        type="button"
        disabled
        className="w-full rounded-2xl bg-green-500 px-6 py-6 text-left text-slate-950 disabled:opacity-80"
      >
        <span className="block text-sm font-medium uppercase tracking-wide">Next session</span>
        <span className="block text-3xl font-bold">{next ? `Next: ${next.label}` : '…'}</span>
        <span className="block text-sm">Session logging arrives in milestone 3</span>
      </button>
      <a href="#/splits" className="mt-4 flex min-h-12 items-center justify-center rounded-xl bg-slate-800 text-slate-200">
        Edit split and days
      </a>
    </Page>
  )
}
