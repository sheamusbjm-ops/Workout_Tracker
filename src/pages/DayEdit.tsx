import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { addDayExercise, removeDayExercise, saveDayExerciseOrder, updateDayExercise } from '../db/repo'
import { move } from '../logic/order'
import { ExercisePicker } from '../components/ExercisePicker'
import { Page } from '../components/Page'
import { BackLink, Button, MiniStepper } from '../components/ui'

export function DayEdit({ id }: { id: number }) {
  const [picking, setPicking] = useState(false)
  const data = useLiveQuery(async () => {
    const day = await db.split_days.get(id)
    const rows = await db.split_day_exercises.where('split_day_id').equals(id).sortBy('position')
    const exercises = await db.exercises.bulkGet(rows.map((r) => r.exercise_id))
    return { day, rows: rows.map((r, i) => ({ ...r, name: exercises[i]?.name ?? 'Unknown exercise' })) }
  }, [id])
  if (!data?.day) return null
  const { day, rows } = data

  return (
    <Page title={day.label} back={<BackLink href={`#/splits/${day.split_id}`}>Split</BackLink>}>
      <ul className="space-y-3">
        {rows.map((r, i) => (
          <li key={r.id} className="rounded-xl bg-slate-800 p-3">
            <div className="flex items-center gap-2">
              <span className="flex-1 font-medium">{r.name}</span>
              <button type="button" aria-label="Move up" disabled={i === 0} className="h-10 w-10 disabled:opacity-20"
                onClick={() => saveDayExerciseOrder(move(rows, i, -1).map((x) => x.id))}>▲</button>
              <button type="button" aria-label="Move down" disabled={i === rows.length - 1} className="h-10 w-10 disabled:opacity-20"
                onClick={() => saveDayExerciseOrder(move(rows, i, 1).map((x) => x.id))}>▼</button>
              <button type="button" aria-label={`Remove ${r.name}`} className="h-10 w-10 text-slate-400"
                onClick={() => removeDayExercise(r.id)}>✕</button>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-sm text-slate-400">
              <div>Sets<MiniStepper label="sets" min={1} max={20} value={r.target_sets}
                onChange={(v) => updateDayExercise(r.id, { target_sets: v })} /></div>
              <div>Min reps<MiniStepper label="min reps" min={1} max={r.rep_max} value={r.rep_min}
                onChange={(v) => updateDayExercise(r.id, { rep_min: v })} /></div>
              <div>Max reps<MiniStepper label="max reps" min={r.rep_min} max={100} value={r.rep_max}
                onChange={(v) => updateDayExercise(r.id, { rep_max: v })} /></div>
            </div>
          </li>
        ))}
      </ul>
      <Button variant="primary" className="mt-4 w-full" onClick={() => setPicking(true)}>+ Add exercise</Button>
      {picking && (
        <ExercisePicker onClose={() => setPicking(false)}
          onPick={async (exerciseId) => { await addDayExercise(id, exerciseId); setPicking(false) }} />
      )}
    </Page>
  )
}
