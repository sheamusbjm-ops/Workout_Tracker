import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { getActiveProfile } from '../db/profile'
import { summarize } from '../logic/stats'
import { Button } from '../components/ui'
import { Empty } from '../components/Page'
import { fmtDate, fmtDuration, plural } from '../format'

const PAGE = 50

export function History() {
  const [limit, setLimit] = useState(PAGE)
  const data = useLiveQuery(async () => {
    const profile = await getActiveProfile()
    if (!profile) return { items: [], more: false }
    const workouts = await db.workouts
      .where('[profile_id+started_at]').between([profile.id, -Infinity], [profile.id, Infinity])
      .reverse().filter((w) => w.ended_at !== null).limit(limit + 1).toArray()
    const items = await Promise.all(workouts.slice(0, limit).map(async (w) => {
      const wes = await db.workout_exercises.where('workout_id').equals(w.id).sortBy('position')
      const exercises = await db.exercises.bulkGet(wes.map((x) => x.exercise_id))
      const sets = await db.sets.where('workout_exercise_id').anyOf(wes.map((x) => x.id)).toArray()
      return { w, names: exercises.map((e) => e?.name ?? '?'), summary: summarize(sets) }
    }))
    return { items, more: workouts.length > limit }
  }, [limit])
  const items = data?.items

  return (
    <div>
      <a href="#/log-past" className="mb-3 flex min-h-12 items-center justify-center rounded-xl bg-zinc-800 text-sm active:bg-zinc-700">+ Log past workout</a>
      {items?.length === 0 && (
        <Empty>No workouts yet. Finish a session, or use “Log past workout” for one you forgot to record.</Empty>
      )}
      <ul className="space-y-3">
        {items?.map(({ w, names, summary }) => (
          <li key={w.id}>
            <a href={`#/history/${w.id}`} className="block rounded-xl bg-zinc-900 p-4 active:bg-zinc-800">
              <div className="flex items-baseline justify-between">
                <span className="text-lg font-semibold">{w.title}</span>
                <span className="text-sm text-zinc-400">{fmtDate(w.started_at)}</span>
              </div>
              <p className="text-sm text-zinc-400">
                {fmtDuration(w.ended_at! - w.started_at)} · {plural(summary.workingSets, 'set')}
              </p>
              <p className="mt-1 line-clamp-2 text-sm text-zinc-300">{names.join(', ')}</p>
            </a>
          </li>
        ))}
      </ul>
      {data?.more && <Button className="mt-3 w-full" onClick={() => setLimit(limit + PAGE)}>Show older workouts</Button>}
    </div>
  )
}
