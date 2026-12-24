import { useLiveQuery } from 'dexie-react-hooks'
import { Suspense } from 'react'
import { lazyPage } from '../lazyPage'
import { MuscleMap } from './Muscles'
import { getActiveProfile } from '../db/profile'
import { loggedExercises } from '../db/queries'
import { Empty, Page } from '../components/Page'
import { fmtDate, plural } from '../format'
import { History } from './History'

// The weight chart needs the chart library, which is most of the size of this tab.
const Body = lazyPage(() => import('./Body').then((m) => m.Body))

export type ProgressTab = 'muscles' | 'history' | 'lifts' | 'body'
const TAB_LABELS: Record<ProgressTab, string> = { muscles: 'Muscles', history: 'History', lifts: 'Lifts', body: 'Weight' }

export function Progress({ tab }: { tab: ProgressTab }) {
  return (
    <Page title="Progress">
      <div className="mb-4 grid grid-cols-4 gap-1 rounded-xl bg-raised p-1 text-sm" role="tablist">
        {(['muscles', 'history', 'lifts', 'body'] as const).map((t) => (
          <a key={t} role="tab" aria-selected={tab === t} href={t === 'muscles' ? '#/progress' : t === 'history' ? '#/history' : `#/progress/${t}`}
            className={`flex min-h-11 items-center justify-center rounded-lg ${tab === t ? 'bg-line font-semibold' : 'text-dim'}`}>
            {TAB_LABELS[t]}
          </a>
        ))}
      </div>
      {tab === 'muscles' ? <MuscleMap /> : tab === 'lifts' ? <Lifts /> : tab === 'history' ? <History /> : <Suspense fallback={null}><Body /></Suspense>}
    </Page>
  )
}

function Lifts() {
  const items = useLiveQuery(async () => {
    const p = await getActiveProfile()
    return p ? loggedExercises(p.id) : []
  }, [])
  if (!items) return null
  if (items.length === 0) return <Empty>Charts appear once you have finished a workout.</Empty>
  return (
    <ul>
      {items.map(({ exercise, date, count }) => (
        <li key={exercise.id}>
          <a href={`#/lift/${exercise.id}`} className="flex min-h-14 items-center justify-between border-b border-line">
            <span>{exercise.name}</span>
            <span className="text-sm text-dim">{plural(count, 'session')} · {fmtDate(date)}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}
