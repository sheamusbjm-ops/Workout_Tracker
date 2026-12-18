import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { getActiveProfile } from '../db/profile'
import { summarize } from '../logic/stats'
import { Empty, Page } from '../components/Page'
import { fmtDate, fmtDuration, plural } from '../format'

const PAGE = 50

export function History() {
  const items = useLiveQuery(async () => {
    const profile = await getActiveProfile()
    if (!profile) return []
    const workouts = await db.workouts
      .where('[profile_id+started_at]').between([profile.id, -Infinity], [profile.id, Infinity])
      .reverse().filter((w) => w.ended_at !== null).limit(PAGE).toArray()
    return Promise.all(workouts.map(async (w) => {
      const wes = await db.workout_exercises.where('workout_id').equals(w.id).sortBy('position')
      const exercises = await db.exercises.bulkGet(wes.map((x) => x.exercise_id))
      const sets = await db.sets.where('workout_exercise_id').anyOf(wes.map((x) => x.id)).toArray()
      return { w, names: exercises.map((e) => e?.name ?? '?'), summary: summarize(sets) }
    }))
  }, [])

  return (
    <Page title="History" action={<a href="#/log-past" className="rounded-xl bg-slate-700 px-4 py-3 text-sm">+ Log past workout</a>}>
      {items?.length === 0 && (
        <Empty>No workouts yet. Finish a session, or use “Log past workout” for one you forgot to record.</Empty>
      )}
      <ul className="space-y-3">
        {items?.map(({ w, names, summary }) => (
          <li key={w.id}>
            <a href={`#/history/${w.id}`} className="block rounded-xl bg-slate-800 p-4 active:bg-slate-700">
              <div className="flex items-baseline justify-between">
                <span className="text-lg font-semibold">{w.title}</span>
                <span className="text-sm text-slate-400">{fmtDate(w.started_at)}</span>
              </div>
              <p className="text-sm text-slate-400">
                {fmtDuration(w.ended_at! - w.started_at)} · {plural(summary.workingSets, 'set')}
              </p>
              <p className="mt-1 line-clamp-2 text-sm text-slate-300">{names.join(', ')}</p>
            </a>
          </li>
        ))}
      </ul>
      {items && items.length === PAGE && <p className="mt-4 text-center text-sm text-slate-500">Showing the latest {PAGE} workouts.</p>}
    </Page>
  )
}
