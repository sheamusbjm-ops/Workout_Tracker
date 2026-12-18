import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { addSplitDay, deleteSplitDay, renameSplit, renameSplitDay, saveDayOrder } from '../db/repo'
import { move } from '../logic/order'
import { Page } from '../components/Page'
import { BackLink, Button, TextInput } from '../components/ui'

export function SplitEdit({ id }: { id: number }) {
  const data = useLiveQuery(async () => {
    const split = await db.splits.get(id)
    const days = await db.split_days.where('split_id').equals(id).sortBy('position')
    const counts = await Promise.all(days.map((d) => db.split_day_exercises.where('split_day_id').equals(d.id).count()))
    return { split, days: days.map((d, i) => ({ ...d, exercises: counts[i] })) }
  }, [id])
  if (!data?.split) return null
  const { split, days } = data

  return (
    <Page title="Edit split" back={<BackLink href="#/splits">Splits</BackLink>}>
      <TextInput defaultValue={split.name} aria-label="Split name" key={split.id}
        onBlur={(e) => renameSplit(id, e.target.value)} />
      <p className="mt-4 mb-2 text-sm text-slate-400">
        Days run in this order. “Next session” is always the day after the last one you completed.
      </p>
      <ul className="space-y-2">
        {days.map((d, i) => (
          <li key={d.id} className="flex items-center gap-2 rounded-xl bg-slate-800 p-2">
            <div className="flex flex-col">
              <button type="button" aria-label="Move up" disabled={i === 0} className="h-8 w-10 disabled:opacity-20"
                onClick={() => saveDayOrder(move(days, i, -1).map((x) => x.id))}>▲</button>
              <button type="button" aria-label="Move down" disabled={i === days.length - 1} className="h-8 w-10 disabled:opacity-20"
                onClick={() => saveDayOrder(move(days, i, 1).map((x) => x.id))}>▼</button>
            </div>
            <TextInput defaultValue={d.label} key={`${d.id}-${d.label}`} aria-label="Day name" className="flex-1"
              onBlur={(e) => e.target.value !== d.label && renameSplitDay(d.id, e.target.value)} />
            <a href={`#/day/${d.id}`} className="flex min-h-12 items-center rounded-xl bg-slate-700 px-3 text-sm">
              {d.exercises} ex ›
            </a>
            <button type="button" aria-label={`Delete ${d.label}`} className="h-12 w-10 text-slate-400"
              onClick={async () => { if (confirm(`Delete ${d.label}?`)) await deleteSplitDay(d.id) }}>✕</button>
          </li>
        ))}
      </ul>
      <Button className="mt-4 w-full" onClick={() => addSplitDay(id, `Day ${days.length + 1}`)}>+ Add day</Button>
    </Page>
  )
}
