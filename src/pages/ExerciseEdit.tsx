import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { MUSCLE_LABELS, MUSCLES, type Muscle } from '../db/muscles'
import { createExercise, deleteExercise, updateExercise, type ExerciseInput } from '../db/repo'
import type { Equipment } from '../db/types'
import { Page } from '../components/Page'
import { BackLink, Button, Label, TextInput } from '../components/ui'

const EQUIPMENT: Equipment[] = ['barbell', 'dumbbell', 'cable', 'machine', 'smith', 'bodyweight', 'kettlebell', 'band', 'other']

const blank: ExerciseInput = {
  name: '', primary_muscle: 'chest', secondary_muscles: [], equipment: 'barbell', is_assisted: false, rest_seconds: null,
}

export function ExerciseEdit({ id }: { id: number | null }) {
  // null = still loading
  const existing = useLiveQuery(async () => (id ? (await db.exercises.get(id)) ?? null : blank), [id], null)
  if (!existing) return null
  return <ExerciseForm id={id} initial={existing} />
}

function ExerciseForm({ id, initial }: { id: number | null; initial: ExerciseInput }) {
  const [form, setForm] = useState<ExerciseInput>(initial)
  const [error, setError] = useState('')

  const set = <K extends keyof ExerciseInput>(k: K, v: ExerciseInput[K]) => setForm((f) => ({ ...f, [k]: v }))
  const toggleSecondary = (m: Muscle) =>
    set('secondary_muscles', form.secondary_muscles.includes(m)
      ? form.secondary_muscles.filter((x) => x !== m) : [...form.secondary_muscles, m])

  async function save() {
    if (!form.primary_muscle) { setError('Pick a primary muscle.'); return }
    try {
      if (id) await updateExercise(id, form)
      else await createExercise(form)
      window.location.hash = '#/exercises'
    } catch (e) { setError((e as Error).message) }
  }
  async function remove() {
    if (!id || !confirm(`Delete ${form.name}?`)) return
    if (await deleteExercise(id)) window.location.hash = '#/exercises'
    else setError('This exercise has logged history, so it can’t be deleted.')
  }

  return (
    <Page title={id ? 'Edit exercise' : 'New exercise'} back={<BackLink href="#/exercises">Exercises</BackLink>}>
      <div className="space-y-5">
        <label className="block"><Label>Name</Label>
          <TextInput value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Kelso Shrug (Dumbbell)" />
        </label>
        <div><Label>Primary muscle</Label>
          <div className="flex flex-wrap gap-2">
            {MUSCLES.map((m) => (
              <button key={m} type="button" onClick={() => setForm((f) => ({ ...f, primary_muscle: m, secondary_muscles: f.secondary_muscles.filter((x) => x !== m) }))}
                className={`rounded-full px-3 py-2 text-sm ${form.primary_muscle === m ? 'bg-zinc-100 text-zinc-950' : 'bg-zinc-900'}`}>
                {MUSCLE_LABELS[m]}
              </button>
            ))}
          </div>
        </div>
        <div><Label>Secondary muscles (count as half a set)</Label>
          <div className="flex flex-wrap gap-2">
            {MUSCLES.filter((m) => m !== form.primary_muscle).map((m) => (
              <button key={m} type="button" onClick={() => toggleSecondary(m)}
                className={`rounded-full px-3 py-2 text-sm ${form.secondary_muscles.includes(m) ? 'bg-zinc-500 text-white' : 'bg-zinc-900'}`}>
                {MUSCLE_LABELS[m]}
              </button>
            ))}
          </div>
        </div>
        <label className="block"><Label>Equipment</Label>
          <select value={form.equipment} onChange={(e) => set('equipment', e.target.value as Equipment)}
            className="min-h-12 w-full rounded-xl bg-zinc-900 px-4 capitalize">
            {EQUIPMENT.map((q) => <option key={q} value={q}>{q}</option>)}
          </select>
        </label>
        <label className="block"><Label>What you log</Label>
          <select value={form.cardio ?? 'lift'}
            onChange={(e) => set('cardio', e.target.value === 'lift' ? undefined : e.target.value as 'distance' | 'time')}
            className="min-h-12 w-full rounded-xl bg-zinc-900 px-4">
            <option value="lift">Weight and reps</option>
            <option value="distance">Time and distance (cardio)</option>
            <option value="time">Time only (yoga, stretching)</option>
          </select>
        </label>
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" className="h-6 w-6 accent-zinc-100" checked={form.is_assisted}
            onChange={(e) => set('is_assisted', e.target.checked)} />
          <span>Assisted lift <span className="text-sm text-zinc-400">(weight is assistance, not load)</span></span>
        </label>
        <label className="block"><Label>Rest timer (seconds, blank = default)</Label>
          <TextInput inputMode="numeric" value={form.rest_seconds ?? ''}
            onChange={(e) => { const n = parseInt(e.target.value, 10); set('rest_seconds', Number.isFinite(n) ? n : null) }} />
        </label>
        {error && <p className="text-red-400">{error}</p>}
        <div className="flex gap-3">
          <Button variant="primary" className="flex-1" onClick={save}>Save</Button>
          {id && <Button variant="danger" onClick={remove}>Delete</Button>}
        </div>
      </div>
    </Page>
  )
}
