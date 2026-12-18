import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from '../db/db'
import {
  addExerciseToWorkout, addSet, deleteWorkout, finishWorkout, incompleteSetCount, lastPerformance,
  removeSet, removeWorkoutExercise, updateSet,
} from '../db/session'
import { useSettings } from '../db/settings'
import { ExercisePicker } from '../components/ExercisePicker'
import { useRestTimer } from '../components/RestTimer'
import { SetRow } from '../components/SetRow'
import { Button } from '../components/ui'
import { fmtDuration } from '../format'

function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(id) }, [ms])
  return now
}

export function Workout({ id }: { id: number }) {
  const settings = useSettings()
  const rest = useRestTimer()
  const now = useNow(15000)
  const [picking, setPicking] = useState(false)

  const data = useLiveQuery(async () => {
    const workout = await db.workouts.get(id)
    if (!workout) return { workout: undefined, items: [] }
    const wes = await db.workout_exercises.where('workout_id').equals(id).sortBy('position')
    const exercises = await db.exercises.bulkGet(wes.map((w) => w.exercise_id))
    const plan = workout.split_day_id !== null
      ? await db.split_day_exercises.where('split_day_id').equals(workout.split_day_id).toArray() : []
    const items = await Promise.all(wes.map(async (we, i) => ({
      we,
      exercise: exercises[i],
      sets: await db.sets.where('workout_exercise_id').equals(we.id).sortBy('set_index'),
      prev: await lastPerformance(we.exercise_id, workout.started_at, workout.split_day_id),
      target: plan.find((p) => p.exercise_id === we.exercise_id),
    })))
    return { workout, items }
  }, [id])

  if (!data) return null
  const { workout, items } = data
  if (!workout) return <main className="p-6">Workout not found. <a className="text-green-400" href="#/">Back</a></main>
  const live = workout.ended_at === null
  const doneSets = items.reduce((n, it) => n + it.sets.filter((s) => s.completed).length, 0)

  async function finish() {
    const open = await incompleteSetCount(id)
    if (open > 0 && !confirm(`${open} unticked set${open === 1 ? '' : 's'} will be discarded. Finish workout?`)) return
    await finishWorkout(id, workout!.started_at > Date.now() - 12 * 3600_000 ? Date.now() : workout!.started_at + 3600_000)
    rest.stop()
    window.location.hash = `#/history/${id}`
  }
  async function discard() {
    if (!confirm('Discard this workout? Nothing from it will be saved.')) return
    await deleteWorkout(id)
    rest.stop()
    window.location.hash = '#/'
  }

  return (
    <main className="mx-auto max-w-xl px-3 pt-safe pb-44">
      <header className="sticky top-0 z-10 -mx-3 flex items-center gap-2 bg-slate-900/95 px-3 py-3 backdrop-blur">
        <div className="flex-1">
          <h1 className="text-xl font-bold">{workout.title}</h1>
          <p className="text-sm text-slate-400">
            {live ? fmtDuration(now - workout.started_at) : 'Editing'} · {doneSets} set{doneSets === 1 ? '' : 's'} done
          </p>
        </div>
        {live && <Button variant="primary" onClick={finish}>Finish</Button>}
      </header>

      <ul className="space-y-4">
        {items.map(({ we, exercise, sets, prev, target }) => {
          const unit = sets[0]?.unit ?? 'lb'
          const step = unit === 'kg' ? settings.stepKg : settings.stepLb
          const increment = unit === 'kg'
            ? (exercise?.is_lower ? settings.incLowerKg : settings.incUpperKg)
            : (exercise?.is_lower ? settings.incLowerLb : settings.incUpperLb)
          return (
            <li key={we.id} className="rounded-2xl bg-slate-800/60 p-2">
              <div className="flex items-start gap-2 px-1 pb-1">
                <div className="flex-1">
                  <h2 className="font-semibold">{exercise?.name ?? 'Unknown exercise'}</h2>
                  <p className="text-xs text-slate-400">
                    {target && `Target ${target.rep_min}–${target.rep_max} reps · `}
                    {exercise?.is_assisted && 'Weight = assistance · '}
                    <button type="button" className="underline decoration-dotted"
                      onClick={() => {
                        const v = prompt('Machine or variant (e.g. "cable stack 2")', we.variant ?? '')
                        if (v !== null) void db.workout_exercises.update(we.id, { variant: v.trim() || null })
                      }}>
                      {we.variant ? `Machine: ${we.variant}` : 'Tag machine'}
                    </button>
                  </p>
                </div>
                <button type="button" className="h-10 px-2 text-sm text-slate-400" aria-label={`Remove ${exercise?.name}`}
                  onClick={() => confirm(`Remove ${exercise?.name} from this workout?`) && removeWorkoutExercise(we.id)}>✕</button>
              </div>
              <ul className="space-y-1">
                {sets.map((s) => (
                  <SetRow key={s.id} set={s} prev={prev?.sets[s.set_index]} weightStep={step}
                    repLimit={settings.highRepLimit} increment={exercise?.is_assisted ? -increment : increment}
                    assisted={exercise?.is_assisted}
                    onChange={(c) => updateSet(s.id, c)}
                    onRemove={() => removeSet(s.id)}
                    onToggleComplete={() => {
                      const completed = !s.completed
                      void updateSet(s.id, { completed })
                      if (completed && live) rest.start(exercise?.rest_seconds ?? settings.defaultRest)
                    }} />
                ))}
              </ul>
              <Button className="mt-1 w-full" onClick={() => addSet(we.id, unit)}>+ Add set</Button>
            </li>
          )
        })}
      </ul>

      <Button className="mt-4 w-full" variant="secondary" onClick={() => setPicking(true)}>+ Add exercise</Button>
      <label className="mt-4 block">
        <span className="mb-1 block text-sm text-slate-400">Notes</span>
        <textarea defaultValue={workout.notes} rows={2} key={workout.id}
          className="w-full rounded-xl bg-slate-800 p-3 outline-none focus:ring-2 focus:ring-green-500"
          onBlur={(e) => db.workouts.update(id, { notes: e.target.value })} />
      </label>
      {live && <Button variant="ghost" className="mt-4 w-full text-red-400" onClick={discard}>Discard workout</Button>}

      {picking && (
        <ExercisePicker onClose={() => setPicking(false)}
          onPick={async (exerciseId) => { await addExerciseToWorkout(id, exerciseId); setPicking(false) }} />
      )}
    </main>
  )
}
