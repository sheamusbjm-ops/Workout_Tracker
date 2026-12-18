import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { UNMAPPED } from '../db/hevyImport'
import { Empty, Page } from '../components/Page'
import { BackLink } from '../components/ui'

export function Unmapped() {
  const list = useLiveQuery(() => db.exercises.where('primary_muscle').equals(UNMAPPED).sortBy('name_key'), [])
  return (
    <Page title="Unmapped exercises" back={<BackLink href="#/exercises">Exercises</BackLink>}>
      <p className="mb-3 text-sm text-slate-400">
        These came from an import and have no muscles yet, so they don’t count toward weekly volume. Tap one to set its muscles,
        or merge it into an existing exercise if it’s a duplicate.
      </p>
      {list?.length === 0 && <Empty>All exercises have muscles assigned.</Empty>}
      <ul>
        {list?.map((e) => (
          <li key={e.id}>
            <a href={`#/exercises/${e.id}`} className="flex min-h-14 items-center justify-between border-b border-slate-800">
              <span>{e.name}</span><span className="text-sm text-amber-400">Set muscles ›</span>
            </a>
          </li>
        ))}
      </ul>
      {(list?.length ?? 0) > 0 && <a href="#/exercises/merge" className="mt-4 block text-center text-green-400">Merge duplicates instead</a>}
    </Page>
  )
}
