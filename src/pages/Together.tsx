import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { getActiveProfile } from '../db/profile'
import { activeWorkout, lastPerformance } from '../db/session'
import { nextSplitDay } from '../logic/nextSession'
import { isWorkingSet } from '../logic/stats'
import type { PastExercise } from '../logic/prefill'
import { Empty, Page } from '../components/Page'
import { BackLink } from '../components/ui'
import { fmtWeight } from '../format'

/** Heaviest working set from a past session, e.g. "185 × 8". */
function best(p: PastExercise | null): string {
  const sets = p?.sets.filter(isWorkingSet) ?? []
  if (sets.length === 0) return '—'
  const top = sets.reduce((a, b) => ((b.weight ?? 0) > (a.weight ?? 0) || ((b.weight ?? 0) === (a.weight ?? 0) && (b.reps ?? 0) > (a.reps ?? 0)) ? b : a))
  return `${top.weight === null ? 'BW' : `${fmtWeight(top.weight)} ${top.unit}`} × ${top.reps}`
}

/** Two lifters' last numbers side by side for today's exercises. */
export function Together() {
  const [otherId, setOtherId] = useState<number | null>(null)
  const data = useLiveQuery(async () => {
    const me = await getActiveProfile()
    if (!me) return null
    const profiles = await db.profiles.toArray()
    const others = profiles.filter((p) => p.id !== me.id)
    const other = others.find((p) => p.id === otherId) ?? others[0]
    // Exercises: my workout in progress, else my next split day's plan.
    const live = await activeWorkout(me.id)
    let title = ''
    let exerciseIds: number[] = []
    if (live) {
      title = live.title
      exerciseIds = (await db.workout_exercises.where('workout_id').equals(live.id).sortBy('position')).map((w) => w.exercise_id)
    } else if (me.split_id) {
      const days = await db.split_days.where('split_id').equals(me.split_id).sortBy('position')
      const last = await db.workouts.where('[profile_id+started_at]').between([me.id, -Infinity], [me.id, Infinity]).reverse()
        .filter((w) => w.ended_at !== null && w.split_day_id !== null && days.some((d) => d.id === w.split_day_id)).first()
      const next = nextSplitDay(days, last?.split_day_id)
      if (next) {
        title = next.label
        exerciseIds = (await db.split_day_exercises.where('split_day_id').equals(next.id).sortBy('position')).map((r) => r.exercise_id)
      }
    }
    const exercises = await db.exercises.bulkGet(exerciseIds)
    const now = Date.now()
    const rows = await Promise.all(exerciseIds.map(async (id, i) => ({
      id, name: exercises[i]?.name ?? '?',
      mine: best(await lastPerformance(me.id, id, now, null)),
      theirs: other ? best(await lastPerformance(other.id, id, now, null)) : '—',
    })))
    return { me, other, others, title, rows }
  }, [otherId])
  if (!data) return null
  const { me, other, others, title, rows } = data

  return (
    <Page title="Train together" back={<BackLink href="#/">Train</BackLink>}>
      {others.length === 0 ? (
        <Empty>Add a second lifter first. <a className="text-green-400" href="#/profiles">Add lifter</a></Empty>
      ) : (
        <>
          {others.length > 1 && (
            <select aria-label="Training partner" value={other?.id} onChange={(e) => setOtherId(Number(e.target.value))}
              className="mb-3 min-h-11 w-full rounded-lg bg-slate-800 px-3">
              {others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          <p className="mb-2 text-sm text-slate-400">{title ? `${title}: best set from each lifter’s last session` : 'No exercises planned.'}</p>
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="text-left text-slate-400">
                <th className="py-2 font-normal">Exercise</th>
                <th className="py-2 text-right font-normal">{me.name}</th>
                <th className="py-2 text-right font-normal">{other?.name}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-slate-800">
                  <td className="py-2 pr-2">{r.name}</td>
                  <td className="py-2 text-right">{r.mine}</td>
                  <td className="py-2 text-right">{r.theirs}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-4 text-xs text-slate-400">Both lifters log on this phone: switch lifter on the Train screen between sets.</p>
        </>
      )}
    </Page>
  )
}
