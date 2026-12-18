import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { db } from '../db/db'
import { deleteBodyWeight, logBodyWeight } from '../db/bodyweight'
import { getActiveProfile } from '../db/profile'
import { convert } from '../logic/progress'
import { CHART } from '../components/chartTheme'
import { Empty } from '../components/Page'
import { Button, TextInput } from '../components/ui'
import { fmtDate, fmtWeight, toLocalInput } from '../format'

export function Body() {
  const [value, setValue] = useState('')
  const [day, setDay] = useState(() => toLocalInput(Date.now()).slice(0, 10))
  const data = useLiveQuery(async () => {
    const profile = await getActiveProfile()
    if (!profile) return null
    const rows = await db.body_weights.where('profile_id').equals(profile.id).sortBy('date')
    return { profile, rows }
  }, [])
  if (!data) return null
  const { profile, rows } = data
  const unit = profile.unit
  const points = rows.map((r) => ({ date: r.date, weight: Math.round(convert(r.weight, r.unit, unit) * 10) / 10 }))

  async function save() {
    const w = parseFloat(value.replace(',', '.'))
    const [y, m, d] = day.split('-').map(Number)
    if (!Number.isFinite(w) || w <= 0 || !y) return
    await logBodyWeight(profile.id, new Date(y, m - 1, d).getTime(), w, unit)
    setValue('')
  }

  return (
    <div>
      <div className="mb-4 grid grid-cols-[1fr_1fr_auto] gap-2">
        <TextInput inputMode="decimal" placeholder={unit} value={value} aria-label={`Bodyweight in ${unit}`}
          onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
        <TextInput type="date" value={day} aria-label="Date" onChange={(e) => setDay(e.target.value)} />
        <Button variant="primary" onClick={save}>Log</Button>
      </div>
      {rows.length === 0 ? <Empty>Log your bodyweight to see a trend. Weighing at the same time of day works best.</Empty> : (
        <>
          {points.length > 1 && (
            <div className="h-56" aria-hidden>
              <ResponsiveContainer>
                <LineChart data={points} margin={{ left: -8, right: 12, top: 8, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={CHART.grid} />
                  <XAxis dataKey="date" type="number" scale="time" domain={['dataMin', 'dataMax']} minTickGap={24}
                    tickFormatter={(t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    stroke={CHART.axis} tick={{ fill: CHART.text, fontSize: 12 }} />
                  <YAxis domain={[(lo: number) => Math.floor(lo - 2), (hi: number) => Math.ceil(hi + 2)]} allowDecimals={false} width={44} stroke={CHART.axis} tick={{ fill: CHART.text, fontSize: 12 }} />
                  <Tooltip contentStyle={CHART.tooltip} itemStyle={{ color: CHART.text }} labelFormatter={(t) => fmtDate(Number(t))}
                    formatter={(v) => [`${v} ${unit}`, 'Bodyweight']} />
                  <Line dataKey="weight" stroke={CHART.series[0]} strokeWidth={2} dot={{ r: 4 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
          <ul className="mt-3">
            {[...rows].reverse().map((r) => (
              <li key={r.id} className="flex min-h-12 items-center justify-between border-b border-slate-800">
                <span>{fmtDate(r.date)}</span>
                <span className="flex items-center gap-3 tabular-nums">
                  {fmtWeight(r.weight)} {r.unit}{r.fat_percent !== null && <span className="text-slate-400">{r.fat_percent}%</span>}
                  <button type="button" aria-label={`Delete ${fmtDate(r.date)} entry`} className="h-10 w-10 text-slate-400"
                    onClick={() => confirm('Delete this entry?') && deleteBodyWeight(r.id)}>✕</button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
