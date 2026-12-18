import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { db } from '../db/db'
import { getActiveProfile } from '../db/profile'
import { exerciseSessions } from '../db/queries'
import { bestReps, prHistory, sessionPoints } from '../logic/progress'
import { Empty, Page } from '../components/Page'
import { BackLink } from '../components/ui'
import { CHART } from '../components/chartTheme'
import { fmtDate, fmtWeight } from '../format'

const shortDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

export function LiftProgress({ id }: { id: number }) {
  const [variant, setVariant] = useState<string | null | 'all'>('all')
  const data = useLiveQuery(async () => {
    const profile = await getActiveProfile()
    const exercise = await db.exercises.get(id)
    if (!profile || !exercise) return null
    return { profile, exercise, sessions: await exerciseSessions(id, profile.id) }
  }, [id])

  const variants = useMemo(() => [...new Set((data?.sessions ?? []).map((s) => s.variant))], [data])
  const filtered = useMemo(
    () => (data?.sessions ?? []).filter((s) => variant === 'all' || s.variant === variant), [data, variant])
  if (!data) return null
  const { profile, exercise } = data
  const unit = profile.unit
  const points = exercise.is_assisted ? [] : sessionPoints(filtered, unit)
  const reps = bestReps(filtered)
  const prs = prHistory(points).reverse()
  const showVariants = variants.length > 1 || variants[0] !== null

  return (
    <Page title={exercise.name} back={<BackLink href="#/progress">Progress</BackLink>}>
      {exercise.equipment === 'cable' && (
        <p className="mb-3 rounded-lg bg-slate-800 p-3 text-sm text-slate-300">
          Cable weights differ between machines and pulleys. Tag the machine during a workout and filter by it here before reading progress.
        </p>
      )}
      {exercise.is_assisted && (
        <p className="mb-3 rounded-lg bg-slate-800 p-3 text-sm text-slate-300">Assisted lift: the weight is assistance, so progress is shown as reps.</p>
      )}
      {showVariants && (
        <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
          {(['all', ...variants] as const).map((v) => (
            <button key={String(v)} type="button" onClick={() => setVariant(v)}
              className={`shrink-0 rounded-full px-3 py-2 text-sm ${variant === v ? 'bg-green-500 text-slate-950' : 'bg-slate-800'}`}>
              {v === 'all' ? 'All machines' : v ?? 'Untagged'}
            </button>
          ))}
        </div>
      )}

      {points.length > 0 ? (
        <>
          <h2 className="mb-1 text-sm text-slate-400">Estimated 1RM (Epley) and top set, {unit}</h2>
          <div className="h-64">
            <ResponsiveContainer>
              <LineChart data={points} margin={{ left: -8, right: 12, top: 8, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={CHART.grid} />
                <XAxis dataKey="date" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={shortDate}
                  stroke={CHART.axis} tick={{ fill: CHART.text, fontSize: 12 }} minTickGap={24} />
                <YAxis domain={['auto', 'auto']} stroke={CHART.axis} tick={{ fill: CHART.text, fontSize: 12 }} width={48} />
                <Tooltip contentStyle={CHART.tooltip} itemStyle={{ color: CHART.text }} labelFormatter={(t) => fmtDate(Number(t))}
                  formatter={(v, name, item) => name === 'Top set'
                    ? [`${fmtWeight(Number(v))} ${unit} × ${(item.payload as { topReps: number }).topReps}`, name]
                    : [`${v} ${unit}`, name]} />
                <Legend wrapperStyle={{ color: CHART.text, fontSize: 12 }} />
                <Line name="Est. 1RM" dataKey="e1rm" stroke={CHART.series[0]} strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} isAnimationActive={false} />
                <Line name="Top set" dataKey="topWeight" stroke={CHART.series[1]} strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      ) : reps.length > 0 ? (
        <>
          <h2 className="mb-1 text-sm text-slate-400">Best set, reps</h2>
          <div className="h-56">
            <ResponsiveContainer>
              <LineChart data={reps} margin={{ left: -16, right: 12, top: 8, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={CHART.grid} />
                <XAxis dataKey="date" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={shortDate}
                  stroke={CHART.axis} tick={{ fill: CHART.text, fontSize: 12 }} minTickGap={24} />
                <YAxis allowDecimals={false} stroke={CHART.axis} tick={{ fill: CHART.text, fontSize: 12 }} />
                <Tooltip contentStyle={CHART.tooltip} itemStyle={{ color: CHART.text }} labelFormatter={(t) => fmtDate(Number(t))} formatter={(v) => [`${v} reps`, 'Best set']} />
                <Line dataKey="reps" stroke={CHART.series[0]} strokeWidth={2} dot={{ r: 4 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      ) : <Empty>No working sets logged for this exercise yet.</Empty>}

      {prs.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-lg font-semibold">PRs</h2>
          <ul className="space-y-1">
            {prs.map((p, i) => (
              <li key={i}>
                <a href={`#/history/${p.workoutId}`} className="flex min-h-11 items-center justify-between rounded-lg bg-slate-800 px-3">
                  <span>🏆 {p.kind === 'e1rm' ? `Est. 1RM ${fmtWeight(p.value)} ${unit}` : `Heaviest ${fmtWeight(p.value)} ${unit} × ${p.reps}`}</span>
                  <span className="text-sm text-slate-400">{fmtDate(p.date)}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {points.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-lg font-semibold">Sessions</h2>
          <table className="w-full text-sm tabular-nums">
            <thead><tr className="text-left text-slate-400"><th className="font-normal">Date</th><th className="font-normal">Top set</th><th className="text-right font-normal">Est. 1RM</th></tr></thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.workoutId} className="border-t border-slate-800">
                  <td className="py-1.5">{fmtDate(p.date)}</td>
                  <td>{fmtWeight(p.topWeight)} × {p.topReps}{p.variant && <span className="text-slate-400"> · {p.variant}</span>}</td>
                  <td className="text-right">{fmtWeight(p.e1rm)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </Page>
  )
}
