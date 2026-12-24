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
    <Page title="Exercises" back={<BackLink href="#/more">More</BackLink>} action={<a href="#/exercises/new" className="rounded-xl bg-accent px-4 py-3 font-semibold text-on-accent">+ New</a>}>
      <TextInput type="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="-mx-4 my-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {MUSCLES.map((m) => (
          <button key={m} type="button" onClick={() => setMuscle(muscle === m ? null : m)}
            className={`shrink-0 min-h-11 rounded-full px-4 text-sm ${muscle === m ? 'bg-soft text-ink' : 'bg-raised text-soft'}`}>
            {MUSCLE_LABELS[m]}
          </button>
        ))}
      </div>
      <p className="mb-1 text-sm text-dim">{results.length} exercises</p>
      <div className="mb-2 flex gap-4 text-sm underline underline-offset-2">
        <a href="#/exercises/unmapped" className="flex min-h-11 items-center">Missing muscles</a>
        <a href="#/exercises/merge" className="flex min-h-11 items-center">Merge duplicates</a>
      </div>
      <ul>
        {results.map((e) => (
          <li key={e.id}>
            <a href={`#/exercises/${e.id}`} className="flex min-h-14 items-center gap-3 border-b border-line">
              <span className="flex w-7 justify-center"><ExerciseIcon name={e.name} /></span>
              <span className="flex flex-col justify-center">
              <span>{e.name}{e.is_custom && <span className="ml-2 text-xs text-dim">custom</span>}</span>
              <span className="text-sm text-dim">
                {e.primary_muscle ? MUSCLE_LABELS[e.primary_muscle as Muscle] ?? e.primary_muscle : <span className="text-mark">Unmapped</span>}
                {e.secondary_muscles.length > 0 && ` · ${e.secondary_muscles.map((m) => MUSCLE_LABELS[m as Muscle] ?? m).join(', ')}`}
              </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      {results.length === 0 && (
        <p className="py-6 text-center text-dim">No exercises match. <a className="underline underline-offset-2" href="#/exercises/new">Add a new one</a>.</p>
      )}
    </Page>
  )
}
