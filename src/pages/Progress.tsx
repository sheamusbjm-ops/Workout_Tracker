import { useLiveQuery } from 'dexie-react-hooks'
import { Suspense } from 'react'
import { lazyPage } from '../lazyPage'
import { MuscleMap } from './Muscles'
import { getActiveProfile } from '../db/profile'
import { exerciseSessions, loggedExercises } from '../db/queries'
import { ActionLink, Eyebrow, Hero } from '../components/kit'
import { Empty, Page } from '../components/Page'
import { fmtDate, fmtWeight, plural } from '../format'
import { sessionPoints, type SessionPoint } from '../logic/progress'
import { spotlight } from '../logic/spotlight'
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
      {tab === 'muscles' ? <><LiftCard /><MuscleMap /></> : tab === 'lifts' ? <Lifts /> : tab === 'history' ? <History /> : <Suspense fallback={null}><Body /></Suspense>}
    </Page>
  )
}

/** The lift that moved most lately. Hidden until one lift has three sessions in six weeks. */
function LiftCard() {
  const data = useLiveQuery(async () => {
    const p = await getActiveProfile()
    if (!p) return null
    const logged = (await loggedExercises(p.id)).filter((l) => l.count >= 3 && !l.exercise.is_assisted && !l.exercise.cardio)
    const lifts = await Promise.all(logged.map(async ({ exercise }) => ({ id: exercise.id, name: exercise.name, points: sessionPoints(await exerciseSessions(exercise.id, p.id), p.unit) })))
    return { lift: spotlight(lifts, Date.now(), p.unit), unit: p.unit }
  }, [])
  if (!data?.lift) return null
  const { lift, unit } = data
  const last = lift.points.at(-1)!
  return (
    <div className="mb-6">
      <Hero>
        <Eyebrow>{lift.name}</Eyebrow>
        <p className="mt-1.5 tabular-nums"><span className="text-4xl font-bold tracking-tight">{fmtWeight(last.topWeight)}</span>
          <span className="ml-2 text-lg text-dim">{unit} × {plural(last.topReps, 'rep')}</span></p>
        <p className="mt-1 text-dim">{lift.note}</p>
        <Trend points={lift.points} unit={unit} />
        <ActionLink href={`#/lift/${lift.exerciseId}`} className="mt-4">See every session</ActionLink>
      </Hero>
    </div>
  )
}

const shortDay = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

/** Top set per session. The page behind the button has the full chart and the numbers. */
function Trend({ points, unit }: { points: readonly SessionPoint[]; unit: string }) {
  const W = 300, H = 72, first = points[0], last = points.at(-1)!
  const low = Math.min(...points.map((p) => p.topWeight)), high = Math.max(...points.map((p) => p.topWeight))
  const x = (p: SessionPoint) => 6 + ((p.date - first.date) / Math.max(1, last.date - first.date)) * (W - 12)
  const y = (p: SessionPoint) => (high === low ? H / 2 : H - 8 - ((p.topWeight - low) / (high - low)) * (H - 16))
  return (
    <figure className="mt-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Heaviest set, ${shortDay(first.date)} to ${shortDay(last.date)}: from ${fmtWeight(first.topWeight)} to ${fmtWeight(last.topWeight)} ${unit}`}>
        {[8, H / 2, H - 8].map((v) => <path key={v} d={`M0 ${v}H${W}`} className="stroke-line" strokeWidth={1} />)}
        <path d={`M${points.map((p) => `${x(p)} ${y(p)}`).join('L')}`} fill="none" className="stroke-soft" strokeWidth={2} strokeLinejoin="round" />
        {points.map((p) => <circle key={p.workoutId} cx={x(p)} cy={y(p)} r={4} className={`stroke-raised ${p === last ? 'fill-mark' : 'fill-soft'}`} strokeWidth={1.5} />)}
      </svg>
      <figcaption className="mt-1 flex justify-between text-sm text-dim tabular-nums">
        {[first, last].map((p, i) => <span key={i}>{shortDay(p.date)} · {fmtWeight(p.topWeight)} {unit}</span>)}
      </figcaption>
    </figure>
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
