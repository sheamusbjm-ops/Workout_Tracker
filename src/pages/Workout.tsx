import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from '../db/db'
import {
  addExerciseToWorkout, swapWorkoutExercise, addSet, applyToWorkingSets, completeAllSets, deleteWorkout, finishWorkout, incompleteSetCount, lastPerformance,
  removeSet, removeWorkoutExercise, updateSet,
} from '../db/session'
import { useSettings } from '../db/settings'
import { ExercisePicker } from '../components/ExercisePicker'
import { useRestTimer } from '../components/RestTimer'
import { CardioSetRow, SetRow } from '../components/SetRow'
import { playDing } from '../components/sound'
import { ExerciseIcon } from '../components/ExerciseIcon'
import { Button } from '../components/ui'
import { fmtDate, fmtDuration, fmtWeight, plural } from '../format'
import { progressionHint, type ProgressionHint } from '../logic/progression'

function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(id) }, [ms])
  return now
}

const BACKFILL_AGE_MS = 12 * 3600_000

export function Workout({ id }: { id: number }) {
  const settings = useSettings()
  const rest = useRestTimer()
  const now = useNow(15000)
  /** null = closed, 'add' = add an exercise, number = swap that workout exercise */
  const [picking, setPicking] = useState<null | 'add' | number>(null)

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
      prev: await lastPerformance(workout.profile_id, we.exercise_id, workout.started_at, workout.split_day_id),
      target: plan.find((p) => p.exercise_id === we.exercise_id),
    })))
    return { workout, items }
  }, [id])

  if (!data) return null
  const { workout, items } = data
  if (!workout) return <main className="p-6">Workout not found. <a className="text-amber-200" href="#/">Back</a></main>
  const live = workout.ended_at === null
  /** a past workout being logged after the fact */
  const backfill = live && workout.started_at < now - BACKFILL_AGE_MS
  const doneSets = items.reduce((n, it) => n + it.sets.filter((s) => s.completed).length, 0)

  async function finish() {
    const open = await incompleteSetCount(id)
    if (open > 0 && !confirm(`${open} unticked set${open === 1 ? '' : 's'} will be discarded. Finish workout?`)) return
    await finishWorkout(id, backfill ? workout!.started_at + 3600_000 : Date.now())
    rest.stop()
    window.location.hash = backfill ? `#/history/${id}` : `#/done/${id}`
  }
  async function discard() {
    if (!confirm('Discard this workout? Nothing from it will be saved.')) return
    await deleteWorkout(id)
    rest.stop()
    window.location.hash = '#/'
  }

  return (
    <main className="mx-auto max-w-xl px-3 pt-safe pb-44">
      <header className="sticky top-0 z-10 -mx-3 flex items-center gap-2 bg-zinc-950/95 px-3 py-3 backdrop-blur">
        <div className="flex-1">
          <h1 className="text-xl font-bold">{workout.title}</h1>
          <p className="text-sm text-zinc-400">
            {backfill ? `Logging ${fmtDate(workout.started_at)}` : live ? fmtDuration(now - workout.started_at) : `Editing ${fmtDate(workout.started_at)}`}
            {' · '}{plural(doneSets, 'set')} done
          </p>
        </div>
        {live
          ? <Button variant="primary" onClick={finish}>{backfill ? 'Save' : 'Finish'}</Button>
          : <a href={`#/history/${id}`} className="flex min-h-12 items-center rounded-xl bg-zinc-100 px-4 font-semibold text-zinc-950">Done</a>}
      </header>
      {backfill && (
        <div className="mb-3 rounded-xl bg-zinc-900 p-3 text-sm text-zinc-300">
          Pre-filled from the session before this date. Adjust anything that was different, then tick the sets you did.
          <Button className="mt-2 w-full" onClick={() => completeAllSets(id)}>Tick all filled-in sets</Button>
        </div>
      )}

      <ul className="space-y-4">
        {items.map(({ we, exercise, sets, prev, target }) => {
          const unit = sets[0]?.unit ?? 'lb'
          const step = unit === 'kg' ? settings.stepKg : settings.stepLb
          const hint: ProgressionHint = target && prev && exercise && !exercise.cardio
            ? progressionHint({
              lastSets: prev.sets, repMin: target.rep_min, repMax: target.rep_max, isLower: exercise.is_lower,
              isAssisted: exercise.is_assisted,
              increments: { upperLb: settings.incUpperLb, lowerLb: settings.incLowerLb, upperKg: settings.incUpperKg, lowerKg: settings.incLowerKg },
            })
            : { kind: 'none' }
          const increment = unit === 'kg'
            ? (exercise?.is_lower ? settings.incLowerKg : settings.incUpperKg)
            : (exercise?.is_lower ? settings.incLowerLb : settings.incUpperLb)
          return (
            <li key={we.id} className="rounded-2xl bg-zinc-900/60 p-2">
              <div className="flex items-start gap-2 px-1 pb-1">
                {exercise && <ExerciseIcon name={exercise.name} className="mt-0.5 h-8 w-8" />}
                <div className="flex-1">
                  <h2 className="font-semibold">{exercise?.name ?? 'Unknown exercise'}</h2>
                  <p className="text-xs text-zinc-400">
                    {target && `Target ${target.rep_min === target.rep_max ? target.rep_max : `${target.rep_min}–${target.rep_max}`} reps · `}
                    {exercise?.is_assisted && 'Weight = assistance · '}
                    <button type="button" className="underline decoration-dotted"
                      onClick={() => {
                        const v = prompt('Machine or variant (e.g. "cable stack 2")', we.variant ?? '')
                        if (v !== null) void db.workout_exercises.update(we.id, { variant: v.trim() || null })
                      }}>
                      {we.variant ? `Machine: ${we.variant}` : 'Tag machine'}
                    </button>
                  </p>
                  {exercise?.form_notes && (
                    <details className="mt-1 text-sm text-zinc-300">
                      <summary className="cursor-pointer text-amber-200">Form tips</summary>
                      <p className="mt-1">{exercise.form_notes}</p>
                    </details>
                  )}
                </div>
                <button type="button" className="flex h-10 items-center gap-1 rounded-lg px-2 text-sm text-zinc-300 active:bg-zinc-800"
                  aria-label={`Swap ${exercise?.name} for another exercise`} onClick={() => setPicking(we.id)}>
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4" /></svg>
                  Swap
                </button>
                <button type="button" className="h-10 px-2 text-sm text-zinc-400" aria-label={`Remove ${exercise?.name}`}
                  onClick={() => confirm(`Remove ${exercise?.name} from this workout?`) && removeWorkoutExercise(we.id)}>✕</button>
              </div>
              {hint.kind !== 'none' && (
                <div className={`mx-1 mb-2 flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${hint.kind === 'repeat' ? 'bg-zinc-800/60 text-zinc-300' : 'bg-amber-200/10 text-amber-100'}`}>
                  <span className="flex-1">
                    {hint.kind === 'increase' && <>⬆ Last time you hit {target!.rep_max}+ on every set. {exercise!.is_assisted ? 'Drop assistance' : 'Go up'} to <strong>{fmtWeight(hint.to)} {hint.unit}</strong> for {target!.rep_min}+ reps.</>}
                    {hint.kind === 'reps' && <>⬆ Top of the range on every set last time. Add a rep or add load.</>}
                    {hint.kind === 'repeat' && <>↻ Repeat {hint.weight !== null ? `${fmtWeight(hint.weight)} ${hint.unit}` : 'it'} and aim for {hint.repTarget} reps on every set.</>}
                  </span>
                  {hint.kind === 'increase' && live && sets.some((x) => !x.completed && x.type !== 'warmup' && x.weight !== hint.to) && (
                    <button type="button" className="h-10 rounded-lg bg-zinc-100 px-3 font-semibold text-zinc-950"
                      onClick={() => applyToWorkingSets(we.id, { weight: hint.to, reps: hint.repTarget })}>Apply</button>
                  )}
                </div>
              )}
              <ul className="space-y-1">
                {exercise?.cardio ? sets.map((s) => (
                  <CardioSetRow key={s.id} set={s} prev={prev?.sets[s.set_index]} withDistance={exercise.cardio === 'distance'}
                    onChange={(c) => updateSet(s.id, c)} onRemove={() => removeSet(s.id)}
                    onToggleComplete={() => {
                      const completed = !s.completed
                      void updateSet(s.id, { completed })
                      if (completed && live && !backfill) { navigator.vibrate?.(30); if (settings.setSound) playDing() }
                    }} />
                )) : sets.map((s) => (
                  <SetRow key={s.id} set={s} prev={prev?.sets[s.set_index]} weightStep={step}
                    repLimit={settings.highRepLimit} increment={exercise?.is_assisted ? -increment : increment}
                    assisted={exercise?.is_assisted}
                    onChange={(c) => updateSet(s.id, c)}
                    onRemove={() => removeSet(s.id)}
                    onToggleComplete={() => {
                      const completed = !s.completed
                      void updateSet(s.id, { completed })
                      if (completed && live && !backfill) {
                        navigator.vibrate?.(30)
                        if (settings.setSound) playDing()
                      }
                      if (completed && live && !backfill) rest.start(exercise?.rest_seconds ?? settings.defaultRest)
                    }} />
                ))}
              </ul>
              <Button className="mt-1 w-full" onClick={() => addSet(we.id, unit, !live)}>+ Add set</Button>
            </li>
          )
        })}
      </ul>

      <Button className="mt-4 w-full" variant="secondary" onClick={() => setPicking('add')}>+ Add exercise</Button>
      <label className="mt-4 block">
        <span className="mb-1 block text-sm text-zinc-400">Notes</span>
        <textarea defaultValue={workout.notes} rows={2} key={workout.id}
          className="w-full rounded-xl bg-zinc-900 p-3 outline-none focus:ring-2 focus:ring-zinc-400"
          onBlur={(e) => db.workouts.update(id, { notes: e.target.value })} />
      </label>
      {live && <Button variant="ghost" className="mt-4 w-full text-red-400" onClick={discard}>Discard workout</Button>}

      {picking !== null && (
        <ExercisePicker onClose={() => setPicking(null)}
          onPick={async (exerciseId) => {
            if (picking === 'add') await addExerciseToWorkout(id, exerciseId)
            else await swapWorkoutExercise(picking, exerciseId)
            setPicking(null)
          }} />
      )}
    </main>
  )
}
