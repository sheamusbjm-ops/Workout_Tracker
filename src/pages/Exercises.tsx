import { ExerciseIcon } from '../components/ExerciseIcon'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { db } from '../db/db'
import { MUSCLE_LABELS, MUSCLES, type Muscle } from '../db/muscles'
import { filterExercises } from '../logic/exerciseSearch'
import { Page } from '../components/Page'
import { BackLink, TextInput } from '../components/ui'

export function Exercises() {
  const exercises = useLiveQuery(() => db.exercises.orderBy('name_key').toArray(), [])
  const [q, setQ] = useState('')
  const [muscle, setMuscle] = useState<Muscle | null>(null)
  const results = useMemo(() => filterExercises(exercises ?? [], q, muscle), [exercises, q, muscle])

  return (
    <Page title="Exercises" back={<BackLink href="#/more">More</BackLink>} action={<a href="#/exercises/new" className="rounded-xl bg-zinc-100 px-4 py-3 font-semibold text-zinc-950">+ New</a>}>
      <TextInput type="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="-mx-4 my-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {MUSCLES.map((m) => (
          <button key={m} type="button" onClick={() => setMuscle(muscle === m ? null : m)}
            className={`shrink-0 rounded-full px-3 py-2 text-sm ${muscle === m ? 'bg-zinc-100 text-zinc-950' : 'bg-zinc-900 text-zinc-300'}`}>
            {MUSCLE_LABELS[m]}
          </button>
        ))}
      </div>
      <p className="mb-1 text-sm text-zinc-500">{results.length} exercises</p>
      <div className="mb-2 flex gap-4 text-sm text-amber-200">
        <a href="#/exercises/unmapped" className="py-2">Missing muscles</a>
        <a href="#/exercises/merge" className="py-2">Merge duplicates</a>
      </div>
      <ul>
        {results.map((e) => (
          <li key={e.id}>
            <a href={`#/exercises/${e.id}`} className="flex min-h-14 items-center gap-3 border-b border-zinc-900">
              <span className="flex w-7 justify-center"><ExerciseIcon name={e.name} /></span>
              <span className="flex flex-col justify-center">
              <span>{e.name}{e.is_custom && <span className="ml-2 text-xs text-amber-200">custom</span>}</span>
              <span className="text-sm text-zinc-400">
                {e.primary_muscle ? MUSCLE_LABELS[e.primary_muscle as Muscle] ?? e.primary_muscle : <span className="text-amber-400">Unmapped</span>}
                {e.secondary_muscles.length > 0 && ` · ${e.secondary_muscles.map((m) => MUSCLE_LABELS[m as Muscle] ?? m).join(', ')}`}
              </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      {results.length === 0 && (
        <p className="py-6 text-center text-zinc-400">No exercises match. <a className="text-amber-200" href="#/exercises/new">Add a new one</a>.</p>
      )}
    </Page>
  )
}
