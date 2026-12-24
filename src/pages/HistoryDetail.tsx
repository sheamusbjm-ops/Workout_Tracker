import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { deleteWorkout, setWorkoutTimes } from '../db/session'
import type { SetType } from '../db/types'
import { summarize } from '../logic/stats'
import { Page } from '../components/Page'
import { BackLink, Button, Label, TextInput } from '../components/ui'
import { fmtDuration, fmtWeight, plural, toLocalInput } from '../format'

const TYPE_TAG: Record<SetType, string> = { normal: '', warmup: 'W', drop: 'D', failure: 'F' }

export function HistoryDetail({ id }: { id: number }) {
  const data = useLiveQuery(async () => {
    const w = await db.workouts.get(id)
    if (!w) return { w: undefined, items: [] }
    const wes = await db.workout_exercises.where('workout_id').equals(id).sortBy('position')
    const exercises = await db.exercises.bulkGet(wes.map((x) => x.exercise_id))
    const items = await Promise.all(wes.map(async (we, i) => ({
      we, exercise: exercises[i], sets: await db.sets.where('workout_exercise_id').equals(we.id).sortBy('set_index'),
    })))
    return { w, items }
  }, [id])
  if (!data) return null
  const { w, items } = data
  if (!w) return <Page title="Not found" back={<BackLink href="#/history">History</BackLink>}><p>This workout was deleted.</p></Page>
  if (w.ended_at === null) return <Page title={w.title} back={<BackLink href="#/history">History</BackLink>}><a className="underline underline-offset-2" href={`#/workout/${id}`}>This workout is still in progress. Open it.</a></Page>
  const all = summarize(items.flatMap((i) => i.sets))
  const durationMs = w.ended_at - w.started_at

  async function remove() {
    if (!confirm('Delete this workout permanently?')) return
    await deleteWorkout(id)
    window.location.hash = '#/history'
  }

  return (
    <Page title={w.title} back={<BackLink href="#/history">History</BackLink>}
      action={<span className="flex gap-2">
        <a href={`#/done/${id}`} className="rounded-xl bg-raised px-4 py-3">Check-in</a>
        <a href={`#/workout/${id}`} className="rounded-xl bg-control px-4 py-3">Edit</a>
      </span>}>
      <p className="-mt-2 mb-4 text-dim">
        {new Date(w.started_at).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' })}
        {' · '}{fmtDuration(durationMs)} · {plural(all.workingSets, 'set')}
      </p>
      {w.notes && <p className="mb-4 rounded-xl bg-raised p-3 text-soft">{w.notes}</p>}
      <ul className="space-y-3">
        {items.map(({ we, exercise, sets }) => (
          <li key={we.id} className="rounded-xl bg-raised p-3">
            <h2 className="font-semibold">{exercise?.name ?? 'Unknown exercise'}</h2>
            {(we.variant || we.notes) && <p className="text-xs text-dim">{[we.variant, we.notes].filter(Boolean).join(' · ')}</p>}
            <ol className="mt-1 space-y-0.5 text-sm tabular-nums">
              {sets.map((s) => (
                <li key={s.id} className="flex gap-3">
                  <span className="w-5 text-dim">{TYPE_TAG[s.type] || s.set_index + 1}</span>
                  <span>{exercise?.cardio
                    ? `${s.duration_seconds !== null ? `${Math.round(s.duration_seconds / 6) / 10} min` : '–'}${s.distance !== null ? ` · ${fmtWeight(s.distance)} ${s.unit === 'kg' ? 'km' : 'mi'}` : ''}`
                    : <>{fmtWeight(s.weight)}{s.weight !== null && ` ${s.unit}`}{exercise?.is_assisted && s.weight !== null && ' assist'} × {s.reps ?? '–'}</>}</span>
                  {s.rpe !== null && <span className="text-dim">RPE {s.rpe}</span>}
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ul>

      <section className="mt-6 space-y-3 rounded-xl bg-raised p-4">
        <h2 className="font-semibold">Date and time</h2>
        <label className="block"><Label>Started</Label>
          <TextInput type="datetime-local" defaultValue={toLocalInput(w.started_at)} key={`s${w.started_at}`}
            onBlur={(e) => { const t = new Date(e.target.value).getTime(); if (Number.isFinite(t)) void setWorkoutTimes(id, t, durationMs) }} />
        </label>
        <label className="block"><Label>Duration (minutes)</Label>
          <TextInput inputMode="numeric" defaultValue={Math.round(durationMs / 60000)} key={`d${durationMs}`}
            onBlur={(e) => { const m = parseInt(e.target.value, 10); if (Number.isFinite(m)) void setWorkoutTimes(id, w.started_at, m * 60000) }} />
        </label>
      </section>
      <Button variant="danger" className="mt-6 w-full" onClick={remove}>Delete workout</Button>
    </Page>
  )
}
