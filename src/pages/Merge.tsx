import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { mergeExercises } from '../db/hevyImport'
import type { Exercise } from '../db/types'
import { ExercisePicker } from '../components/ExercisePicker'
import { Page } from '../components/Page'
import { BackLink, Button } from '../components/ui'
import { plural } from '../format'

function Slot({ which, x, onPick }: { which: 'keep' | 'drop'; x: { e: Exercise; uses: number } | null | undefined; onPick: () => void }) {
  return (
    <button type="button" onClick={onPick} className="block w-full rounded-xl bg-slate-800 p-4 text-left">
      <span className="block text-sm text-slate-400">{which === 'keep' ? 'Keep' : 'Merge into it (will be removed)'}</span>
      <span className="block text-lg">{x ? x.e.name : 'Choose exercise…'}</span>
      {x && <span className="text-sm text-slate-400">{plural(x.uses, 'logged session')}</span>}
    </button>
  )
}

export function Merge() {
  const [keepId, setKeepId] = useState<number | null>(null)
  const [dropId, setDropId] = useState<number | null>(null)
  const [picking, setPicking] = useState<'keep' | 'drop' | null>(null)
  const [msg, setMsg] = useState('')
  const info = useLiveQuery(async () => {
    const load = async (id: number | null) => {
      if (id === null) return null
      const e = await db.exercises.get(id)
      return e ? { e, uses: await db.workout_exercises.where('exercise_id').equals(id).count() } : null
    }
    return { keep: await load(keepId), drop: await load(dropId) }
  }, [keepId, dropId])

  async function merge() {
    if (!info?.keep || !info.drop) return
    if (!confirm(`Move all ${info.drop.e.name} history into ${info.keep.e.name} and remove ${info.drop.e.name}?`)) return
    await mergeExercises(info.keep.e.id, info.drop.e.id)
    setMsg(`Merged ${info.drop.e.name} into ${info.keep.e.name}.`)
    setDropId(null)
  }

  return (
    <Page title="Merge exercises" back={<BackLink href="#/exercises">Exercises</BackLink>}>
      <p className="mb-4 text-sm text-slate-400">
        Combine near-duplicates like “Tricep Pushdown (V Bar)” and “Triceps Pushdown”. Nothing is merged automatically.
      </p>
      <div className="space-y-3">
        <Slot which="keep" x={info?.keep} onPick={() => setPicking('keep')} />
        <Slot which="drop" x={info?.drop} onPick={() => setPicking('drop')} />
      </div>
      <Button variant="primary" className="mt-4 w-full" disabled={!info?.keep || !info.drop || keepId === dropId} onClick={merge}>Merge</Button>
      {msg && <p role="status" className="mt-3 text-green-300">{msg}</p>}
      {picking && (
        <ExercisePicker onClose={() => setPicking(null)}
          onPick={(id) => { if (picking === 'keep') setKeepId(id); else setDropId(id); setPicking(null) }} />
      )}
    </Page>
  )
}
