import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { db } from '../db/db'
import { MUSCLE_LABELS, type Muscle } from '../db/muscles'
import { filterExercises } from '../logic/exerciseSearch'
import { Button, TextInput } from './ui'

/** Full-screen sheet for choosing an exercise. */
export function ExercisePicker({ onPick, onClose }: { onPick: (id: number) => void; onClose: () => void }) {
  const exercises = useLiveQuery(() => db.exercises.orderBy('name_key').toArray(), [])
  const [q, setQ] = useState('')
  const results = useMemo(() => filterExercises(exercises ?? [], q, null), [exercises, q])
  return (
    <div className="fixed inset-0 z-20 flex flex-col bg-slate-900 pt-safe">
      <div className="flex gap-2 p-4">
        <TextInput autoFocus placeholder="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
      <ul className="flex-1 overflow-y-auto px-4 pb-safe">
        {results.map((e) => (
          <li key={e.id}>
            <button type="button" className="flex min-h-14 w-full flex-col justify-center border-b border-slate-800 text-left"
              onClick={() => onPick(e.id)}>
              <span>{e.name}</span>
              <span className="text-sm text-slate-400">{MUSCLE_LABELS[e.primary_muscle as Muscle] ?? e.primary_muscle}</span>
            </button>
          </li>
        ))}
        {results.length === 0 && <li className="py-6 text-slate-400">No matches. Add it from the Exercises tab.</li>}
      </ul>
    </div>
  )
}
