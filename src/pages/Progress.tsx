import { useLiveQuery } from 'dexie-react-hooks'
import { MuscleMap } from './Muscles'
import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { getActiveProfile } from '../db/profile'
import { MUSCLE_LABELS, type Muscle } from '../db/muscles'
import { loggedExercises, volumeSets } from '../db/queries'
import { useSettings } from '../db/settings'
import { weekStart, weeklyVolume } from '../logic/volume'
import { Empty, Page } from '../components/Page'
import { fmtDate, plural } from '../format'
import { CHART } from '../components/chartTheme'
import { Body } from './Body'

export type ProgressTab = 'muscles' | 'lifts' | 'volume' | 'body'
const TAB_LABELS: Record<ProgressTab, string> = { muscles: 'Muscles', lifts: 'Lifts', volume: 'Volume', body: 'Weight' }

export function Progress({ tab }: { tab: ProgressTab }) {
  return (
    <Page title="Progress">
      <div className="mb-4 grid grid-cols-4 gap-1 rounded-xl bg-zinc-900 p-1 text-sm" role="tablist">
        {(['muscles', 'lifts', 'volume', 'body'] as const).map((t) => (
          <a key={t} role="tab" aria-selected={tab === t} href={t === 'muscles' ? '#/progress' : `#/progress/${t}`}
            className={`flex min-h-11 items-center justify-center rounded-lg ${tab === t ? 'bg-zinc-700 font-semibold' : 'text-zinc-400'}`}>
            {TAB_LABELS[t]}
          </a>
        ))}
      </div>
      {tab === 'muscles' ? <MuscleMap /> : tab === 'lifts' ? <Lifts /> : tab === 'volume' ? <Volume /> : <Body />}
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
          <a href={`#/lift/${exercise.id}`} className="flex min-h-14 items-center justify-between border-b border-zinc-900">
            <span>{exercise.name}</span>
            <span className="text-sm text-zinc-400">{plural(count, 'session')} · {fmtDate(date)}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}

function Volume() {
  const settings = useSettings()
  const [offset, setOffset] = useState(0)
  const [thisWeek] = useState(() => weekStart(Date.now()))
  const sets = useLiveQuery(async () => {
    const p = await getActiveProfile()
    return p ? volumeSets(p.id, thisWeek - 12 * 7 * 86400_000) : []
  }, [thisWeek])
  const weeks = useMemo(() => weeklyVolume(sets ?? [], settings.secondaryWeight), [sets, settings.secondaryWeight])
  // step back by calendar week; setDate handles DST
  const selected = useMemo(() => { const d = new Date(thisWeek); d.setDate(d.getDate() - 7 * offset); return d.getTime() }, [thisWeek, offset])
  const rows = [...(weeks.get(selected) ?? new Map<string, number>())]
    .map(([m, v]) => ({ muscle: MUSCLE_LABELS[m as Muscle] ?? m, sets: v }))
    .sort((a, b) => b.sets - a.sets)

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <button type="button" className="h-11 w-11 rounded-lg bg-zinc-900" aria-label="Previous week"
          disabled={offset >= 12} onClick={() => setOffset(offset + 1)}>‹</button>
        <span className="font-medium">{offset === 0 ? 'This week' : `Week of ${fmtDate(selected)}`}</span>
        <button type="button" className="h-11 w-11 rounded-lg bg-zinc-900 disabled:opacity-30" aria-label="Next week"
          disabled={offset === 0} onClick={() => setOffset(offset - 1)}>›</button>
      </div>
      {rows.length === 0 ? <Empty>No working sets logged this week.</Empty> : (
        <>
          <div style={{ height: rows.length * 32 + 40 }} aria-hidden>
            <ResponsiveContainer>
              <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 24, top: 4, bottom: 4 }} barCategoryGap={2}>
                <CartesianGrid horizontal={false} stroke={CHART.grid} />
                <XAxis type="number" allowDecimals={false} stroke={CHART.axis} tick={{ fill: CHART.text, fontSize: 12 }} />
                <YAxis type="category" dataKey="muscle" width={88} stroke={CHART.axis} tick={{ fill: CHART.text, fontSize: 12 }} />
                <Tooltip cursor={{ fill: 'rgba(148,163,184,0.12)' }} contentStyle={CHART.tooltip}
                  formatter={(v) => [`${v} hard sets`, '']} separator="" />
                <Bar dataKey="sets" fill={CHART.series[0]} radius={[0, 4, 4, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <table className="mt-3 w-full text-sm">
            <thead><tr className="text-left text-zinc-400"><th className="py-1 font-normal">Muscle</th><th className="py-1 text-right font-normal">Hard sets</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.muscle} className="border-t border-zinc-900"><td className="py-1.5">{r.muscle}</td><td className="py-1.5 text-right tabular-nums">{r.sets}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <p className="mt-3 text-xs text-zinc-400">
        Working sets only (no warm-ups). Primary muscle counts 1 set, each secondary muscle {settings.secondaryWeight}. Change this in Settings.
      </p>
    </div>
  )
}
