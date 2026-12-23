import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { BodyFigure, HEAT } from '../components/BodyMap'
import { MUSCLES, MUSCLE_LABELS, type Muscle } from '../db/muscles'
import { getActiveProfile } from '../db/profile'
import { volumeSets } from '../db/queries'
import { useSettings } from '../db/settings'
import { muscleStats, volumeStatus, type MuscleStat } from '../logic/muscleStats'
import { weeklyVolume, weekStart } from '../logic/volume'
import { daysAgoLabel } from '../logic/week'
import { fmtDate } from '../format'

type Mode = 'recovery' | 'volume'

export function fatigueStep(recovery: number) {
  return recovery >= 90 ? 0 : recovery >= 70 ? 1 : recovery >= 45 ? 2 : recovery >= 20 ? 3 : 4
}
function volumeStep(sets: number) {
  return sets <= 0 ? 0 : sets < 5 ? 1 : sets < 10 ? 2 : sets <= 20 ? 3 : 4
}
const label = (m: string) => MUSCLE_LABELS[m as Muscle] ?? m

export function readyLabel(s: MuscleStat) {
  if (s.readyInHours === 0) return 'Ready to train'
  if (s.readyInHours < 24) return `Ready in ~${s.readyInHours} h`
  const d = Math.round(s.readyInHours / 24)
  return `Ready in ~${d} day${d === 1 ? '' : 's'}`
}

export function useMuscleStats() {
  const settings = useSettings()
  const [now] = useState(() => Date.now())
  const sets = useLiveQuery(async () => {
    const p = await getActiveProfile()
    return p ? volumeSets(p.id, now - 9 * 7 * 86400_000) : []
  }, [now])
  return useMemo(() => sets && muscleStats(MUSCLES, sets, now, { secondaryWeight: settings.secondaryWeight }),
    [sets, now, settings.secondaryWeight])
}

const MAX_WEEKS_BACK = 12

/** Hard sets per muscle for a past week; undefined while loading. */
function usePastWeek(offset: number) {
  const { secondaryWeight } = useSettings()
  const [thisWeek] = useState(() => weekStart(Date.now()))
  const sets = useLiveQuery(async () => {
    const p = await getActiveProfile()
    return p ? volumeSets(p.id, thisWeek - (MAX_WEEKS_BACK + 1) * 7 * 86400_000) : []
  }, [thisWeek])
  // step back by calendar week; setDate handles DST
  const start = useMemo(() => { const d = new Date(thisWeek); d.setDate(d.getDate() - 7 * offset); return d.getTime() }, [thisWeek, offset])
  const weeks = useMemo(() => sets && weeklyVolume(sets, secondaryWeight), [sets, secondaryWeight])
  return { start, volume: weeks && (weeks.get(start) ?? new Map<string, number>()) }
}

export function MuscleMap() {
  const stats = useMuscleStats()
  const { secondaryWeight } = useSettings()
  const [offset, setOffset] = useState(0)
  const week = usePastWeek(offset)
  const [mode, setMode] = useState<Mode>('recovery')
  const [picked, setPicked] = useState<string | null>(null)

  if (!stats) return <p className="text-zinc-400">Loading…</p>
  const all = [...stats.values()]
  const fresh = all.filter((s) => s.recovery >= 90)
  const mostWorked = [...all].sort((a, b) => a.recovery - b.recovery || b.thisWeek - a.thisWeek)[0]
  const selected = picked ?? (mostWorked && mostWorked.recovery < 100 ? mostWorked.muscle : null)
  const setsOf = (s: MuscleStat) => (offset === 0 ? s.thisWeek : week.volume?.get(s.muscle) ?? 0)
  const level = (m: string) => {
    const s = stats.get(m)
    if (!s) return 0
    return mode === 'recovery' ? fatigueStep(s.recovery) : volumeStep(setsOf(s))
  }
  const fill = (m: string) => HEAT[level(m)]
  const sel = selected ? stats.get(selected) : undefined

  return (
    <div>
      <div role="tablist" className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-zinc-900 p-1 text-sm">
        {(['recovery', 'volume'] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
            className={`min-h-10 rounded-lg ${mode === m ? 'bg-zinc-100 font-medium text-zinc-950' : 'text-zinc-400'}`}>
            {m === 'recovery' ? 'Recovery' : 'Weekly sets'}
          </button>
        ))}
      </div>

      {mode === 'volume' && (
        <div className="mb-2 flex items-center justify-between">
          <button type="button" className="h-11 w-11 rounded-lg bg-zinc-900 disabled:opacity-30" aria-label="Previous week"
            disabled={offset >= MAX_WEEKS_BACK} onClick={() => setOffset(offset + 1)}>‹</button>
          <span className="font-medium">{offset === 0 ? 'This week' : `Week of ${fmtDate(week.start)}`}</span>
          <button type="button" className="h-11 w-11 rounded-lg bg-zinc-900 disabled:opacity-30" aria-label="Next week"
            disabled={offset === 0} onClick={() => setOffset(offset - 1)}>›</button>
        </div>
      )}

      <p className="text-sm text-zinc-400">
        {mode === 'recovery'
          ? <><span className="font-medium text-zinc-100">{fresh.length} of {all.length}</span> muscle groups fresh. Tap a muscle for its stats.</>
          : <>Hard sets per muscle, Monday to Sunday. Most people grow well on about 10–20 a week.</>}
      </p>

      <div className="mt-2 grid grid-cols-2 gap-2">
        <BodyFigure side="front" level={level} selected={selected} onSelect={setPicked} label="Front muscles" />
        <BodyFigure side="back" level={level} selected={selected} onSelect={setPicked} label="Back muscles" />
      </div>

      <Legend mode={mode} />

      {sel && <Detail s={sel} />}

      <h2 className="mt-6 mb-2 text-sm font-medium text-zinc-400">All muscle groups</h2>
      <ul className="divide-y divide-zinc-900 rounded-2xl bg-zinc-900/60">
        {[...all].sort((a, b) => mode === 'recovery' ? a.recovery - b.recovery : setsOf(b) - setsOf(a)).map((s) => (
          <li key={s.muscle}>
            <button type="button" onClick={() => { setPicked(s.muscle); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
              aria-pressed={selected === s.muscle}
              className={`flex min-h-12 w-full items-center gap-3 px-4 text-left ${selected === s.muscle ? 'bg-zinc-800/70' : ''}`}>
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: fill(s.muscle) }} aria-hidden />
              <span className="flex-1">{label(s.muscle)}</span>
              <span className="tabular-nums text-sm text-zinc-400">
                {mode === 'recovery' ? `${s.recovery}%` : `${setsOf(s)} sets`}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-zinc-500">
        Recovery is an estimate from your logged hard sets: a session's fatigue fades over 2 to 5 days depending on how many sets you did.
        Secondary muscles count as {secondaryWeight} of a set, which you can change in Settings. Focus is the share of a workout's sets that hit the muscle.
      </p>
    </div>
  )
}

function Legend({ mode }: { mode: Mode }) {
  const ramp = HEAT
  const [lo, hi] = mode === 'recovery' ? ['Fresh', 'Fried'] : ['0 sets', '20+']
  return (
    <div className="mt-2 flex items-center justify-center gap-2 text-xs text-zinc-400" aria-hidden>
      <span>{lo}</span>
      <span className="flex gap-0.5">{ramp.map((c) => <span key={c} className="h-2.5 w-6 rounded-sm" style={{ background: c, boxShadow: c === ramp[0] ? undefined : `0 0 6px ${c}` }} />)}</span>
      <span>{hi}</span>
    </div>
  )
}

function Detail({ s }: { s: MuscleStat }) {
  const [now] = useState(() => Date.now())
  const status = volumeStatus(s.thisWeek)
  const max = Math.max(1, ...s.trend)
  return (
    <section aria-label={`${label(s.muscle)} stats`} className="mt-4 rounded-2xl bg-zinc-900 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{label(s.muscle)}</h2>
          <p className="text-sm text-zinc-400">
            {s.lastTrained ? `Last trained ${daysAgoLabel(s.lastTrained, now)}` : 'Not trained in the last 8 weeks'}
          </p>
        </div>
        <RecoveryRing pct={s.recovery} />
      </div>
      <p className="mt-1 text-sm font-medium text-amber-100">{readyLabel(s)}</p>

      <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
        <Stat label="Sets this week" value={String(s.thisWeek)}
          note={status === 'low' ? 'Below 10' : status === 'high' ? 'Above 20' : 'In the 10–20 range'} />
        <Stat label="Weekly average" value={String(s.avgWeek)} note="Last 4 weeks" />
        <Stat label="Focus per workout" value={`${s.focus}%`} note={`Last time ${s.lastFocus}%`} />
        <Stat label="Times a week" value={String(s.frequency)} note={`${s.share}% of all your sets`} />
      </dl>

      <h3 className="mt-4 text-xs uppercase tracking-wide text-zinc-500">Sets per week, last 8 weeks</h3>
      <div className="mt-2 flex h-16 items-end gap-1" role="img"
        aria-label={`Sets per week, oldest first: ${s.trend.join(', ')}`}>
        {s.trend.map((v, i) => (
          <div key={i} className="flex h-full flex-1 flex-col justify-end">
            <div className={`rounded-t ${i === s.trend.length - 1 ? 'bg-zinc-100' : 'bg-zinc-600'}`}
              style={{ height: `${Math.max(v > 0 ? 6 : 2, (v / max) * 100)}%` }} title={`${v} sets`} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-zinc-500"><span>8 weeks ago</span><span>This week: {s.thisWeek}</span></div>

      {s.topExercises.length > 0 && (
        <>
          <h3 className="mt-4 text-xs uppercase tracking-wide text-zinc-500">Top exercises, last 4 weeks</h3>
          <ul className="mt-1 text-sm">
            {s.topExercises.map((e) => (
              <li key={e.name} className="flex justify-between py-1"><span>{e.name}</span><span className="tabular-nums text-zinc-400">{e.sets} sets</span></li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

function Stat({ label: l, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-xl bg-zinc-950/60 px-3 py-2">
      <dt className="text-xs text-zinc-400">{l}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
      <dd className="text-xs text-zinc-500">{note}</dd>
    </div>
  )
}

export function RecoveryRing({ pct, size = 64 }: { pct: number; size?: number }) {
  const r = 26, c = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label={`${pct}% recovered`}>
      <circle cx="32" cy="32" r={r} fill="none" stroke="#27272a" strokeWidth="6" />
      <circle cx="32" cy="32" r={r} fill="none" stroke={pct >= 90 ? '#f4f4f5' : '#f59e0b'} strokeWidth="6" strokeLinecap="round"
        strokeDasharray={`${(pct / 100) * c} ${c}`} transform="rotate(-90 32 32)" />
      <text x="32" y="37" textAnchor="middle" className="fill-zinc-100 text-[15px] font-semibold">{pct}%</text>
    </svg>
  )
}
