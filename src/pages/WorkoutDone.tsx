import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState, type ReactNode } from 'react'
import { db } from '../db/db'
import { MUSCLE_LABELS, type Muscle } from '../db/muscles'
import { emptyReview, recentReviews, saveReview } from '../db/review'
import { setWorkoutTimes } from '../db/session'
import type { LiftFeel, WorkoutReview } from '../db/types'
import { coachTips, type CoachTip } from '../logic/coach'
import { summarize } from '../logic/stats'
import { ExerciseIcon } from '../components/ExerciseIcon'
import { fmtWeight } from '../format'
import { useMuscleStats } from './Muscles'

export function WorkoutDone({ id }: { id: number }) {
  const data = useLiveQuery(async () => {
    const w = await db.workouts.get(id)
    if (!w) return null
    const wes = await db.workout_exercises.where('workout_id').equals(id).sortBy('position')
    const exercises = await db.exercises.bulkGet(wes.map((x) => x.exercise_id))
    const sets = await db.sets.where('workout_exercise_id').anyOf(wes.map((x) => x.id)).toArray()
    const review = (await db.workout_reviews.get(id)) ?? emptyReview(id, w.profile_id)
    const history = await recentReviews(w.profile_id, 10)
    const feelIds = new Set(history.flatMap((r) => Object.keys(r.lift_feel ?? {}).map(Number)))
    const named = await db.exercises.bulkGet([...feelIds])
    return {
      w, review, history, sets,
      exercises: exercises.filter((e) => e !== undefined),
      names: new Map(named.filter((e) => e !== undefined).map((e) => [e!.id, e!.name])),
    }
  }, [id])
  const stats = useMuscleStats()
  const [now] = useState(() => Date.now())

  const tips = useMemo<CoachTip[]>(() => {
    if (!data) return []
    const low = stats ? [...stats.values()].filter((s) => s.avgWeek > 0 && s.avgWeek < 10 && s.thisWeek < 10 && s.share >= 5)
      .map((s) => MUSCLE_LABELS[s.muscle as Muscle] ?? s.muscle) : []
    return coachTips({ reviews: data.history, exerciseNames: data.names, lowVolumeMuscles: low, now })
  }, [data, stats, now])

  if (!data) return null
  const { w, review, sets, exercises } = data
  const summary = summarize(sets)
  const minutes = w.ended_at ? Math.round((w.ended_at - w.started_at) / 60000) : 0
  const save = (c: Partial<WorkoutReview>) => saveReview(id, w.profile_id, c)
  const setMinutes = (m: number) => setWorkoutTimes(id, w.started_at, Math.max(1, m) * 60000)
  const unit = sets[0]?.unit ?? 'lb'
  const lifts = exercises.filter((e) => !e.cardio)

  return (
    <main className="mx-auto max-w-xl px-4 pt-safe pb-28">
      <section className="relative mt-6 overflow-hidden rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-800 via-zinc-900 to-zinc-950 p-5">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-amber-500/25 blur-3xl" />
        <p className="relative text-xs font-medium uppercase tracking-[0.2em] text-amber-200">Workout complete</p>
        <h1 className="relative mt-1 text-3xl font-bold">{w.title}</h1>
        <div className="relative mt-4 grid grid-cols-3 gap-2 text-center">
          <Stat value={String(summary.workingSets)} label={summary.workingSets === 1 ? 'working set' : 'working sets'} />
          <Stat value={`${fmtWeight(Math.round(summary.volume))}`} label={`${unit} moved`} />
          <Stat value={String(exercises.length)} label={exercises.length === 1 ? 'exercise' : 'exercises'} />
        </div>
      </section>

      <Card title="Duration">
        <div className="flex items-center gap-2">
          <button type="button" className="h-12 w-12 rounded-xl bg-zinc-800 text-xl" aria-label="5 minutes less" onClick={() => setMinutes(minutes - 5)}>−</button>
          <label className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-zinc-950/60">
            <input type="number" inputMode="numeric" aria-label="Duration in minutes" key={minutes} defaultValue={minutes}
              className="h-12 w-20 bg-transparent text-center text-2xl font-semibold tabular-nums outline-none"
              onBlur={(e) => { const m = parseInt(e.target.value, 10); if (Number.isFinite(m) && m !== minutes) void setMinutes(m) }} />
            <span className="text-zinc-400">min</span>
          </label>
          <button type="button" className="h-12 w-12 rounded-xl bg-zinc-800 text-xl" aria-label="5 minutes more" onClick={() => setMinutes(minutes + 5)}>+</button>
        </div>
      </Card>

      <Card title="Quick check-in" note="Optional. Your answers help the coach tune your plan.">
        <Chips label="How hard was it overall?" value={review.effort} onChange={(v) => save({ effort: v })}
          options={[[4, 'Easy'], [6, 'Moderate'], [8, 'Hard'], [10, 'All out']]} />
        <Chips label="Energy" value={review.energy} onChange={(v) => save({ energy: v })}
          options={[[1, 'Drained'], [2, 'Low'], [3, 'OK'], [4, 'Good'], [5, 'Great']]} />
        <Chips label="Sleep last night" value={review.sleep} onChange={(v) => save({ sleep: v })}
          options={[['lt5', '< 5 h'], ['5-6', '5–6 h'], ['7-8', '7–8 h'], ['9+', '9+ h']]} />
        <Chips label="Ate before training?" value={review.fuel} onChange={(v) => save({ fuel: v })}
          options={[['meal', 'Full meal'], ['snack', 'Snack'], ['fasted', 'Nothing']]} />
        <Chips label="Hitting your protein today?" value={review.protein} onChange={(v) => save({ protein: v })}
          options={[['yes', 'Yes'], ['no', 'No'], ['unsure', 'Not sure']]} />
        <Chips label="How busy was the gym?" value={review.crowd} onChange={(v) => save({ crowd: v })}
          options={[['empty', 'Quiet'], ['some', 'Normal'], ['packed', 'Packed']]} />
        <Chips label="Any pain or tweaks?" value={review.pain} onChange={(v) => save({ pain: v })}
          options={[['none', 'None'], ['minor', 'A little'], ['yes', 'Yes']]} />
      </Card>

      {lifts.length > 0 && (
        <Card title="How did each lift feel?">
          <ul className="space-y-3">
            {lifts.map((e) => (
              <li key={e.id}>
                <div className="mb-1.5 flex items-center gap-2 text-sm">
                  <ExerciseIcon name={e.name} className="h-5 w-5" /><span>{e.name}</span>
                </div>
                <Chips value={review.lift_feel?.[e.id] ?? null}
                  onChange={(v) => { const f = { ...review.lift_feel }; if (v) f[e.id] = v; else delete f[e.id]; void save({ lift_feel: f }) }}
                  options={[['easy', 'Easy'], ['solid', 'Solid'], ['grind', 'Grind'], ['pain', 'Hurt']] as [LiftFeel, string][]} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Anything else?">
        <textarea rows={2} defaultValue={review.notes} placeholder="Felt strong, tweaked my shoulder, gym music was terrible…"
          className="w-full rounded-xl bg-zinc-950/60 p-3 outline-none focus:ring-2 focus:ring-zinc-500"
          onBlur={(e) => e.target.value !== review.notes && save({ notes: e.target.value })} />
      </Card>

      <CoachCard tips={tips} />

      <a href={`#/history/${id}`}
        className="mt-5 flex min-h-14 items-center justify-center rounded-2xl bg-zinc-100 text-lg font-semibold text-zinc-950 active:bg-zinc-300">
        Done
      </a>
    </main>
  )
}

export function CoachCard({ tips, limit = 4 }: { tips: CoachTip[]; limit?: number }) {
  if (tips.length === 0) return null
  return (
    <section aria-label="Coach" className="mt-4 rounded-2xl bg-zinc-900 p-4">
      <h2 className="flex items-center gap-2 text-sm font-medium uppercase tracking-wide text-zinc-400">
        <svg viewBox="0 0 24 24" className="h-4 w-4 text-amber-200" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 3l1.8 4.7L18.5 9l-4.7 1.8L12 15.5l-1.8-4.7L5.5 9l4.7-1.3z" /><path d="M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z" /></svg>
        Coach
      </h2>
      <ul className="mt-2 space-y-3">
        {tips.slice(0, limit).map((t) => (
          <li key={t.id} className="flex gap-3">
            <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${t.tone === 'heads-up' ? 'bg-amber-400' : t.tone === 'good' ? 'bg-zinc-100' : 'bg-sky-400'}`} />
            <div>
              <p className="font-medium">{t.title}</p>
              <p className="text-sm text-zinc-400">{t.body}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-zinc-950/50 px-2 py-3">
      <div className="text-xl font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-zinc-400">{label}</div>
    </div>
  )
}

function Card({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="mt-4 rounded-2xl bg-zinc-900 p-4">
      <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-400">{title}</h2>
      {note && <p className="mt-0.5 text-xs text-zinc-500">{note}</p>}
      <div className="mt-3 space-y-4">{children}</div>
    </section>
  )
}

function Chips<T extends string | number>({ label, value, options, onChange }: {
  label?: string; value: T | null; options: [T, string][]; onChange: (v: T | null) => void
}) {
  return (
    <div role="group" aria-label={label}>
      {label && <p className="mb-1.5 text-sm">{label}</p>}
      <div className="flex flex-wrap gap-1.5">
        {options.map(([v, l]) => (
          <button key={String(v)} type="button" aria-pressed={value === v}
            onClick={() => onChange(value === v ? null : v)}
            className={`min-h-10 rounded-full px-4 text-sm ${value === v ? 'bg-zinc-100 font-medium text-zinc-950' : 'bg-zinc-800 text-zinc-300 active:bg-zinc-700'}`}>
            {l}
          </button>
        ))}
      </div>
    </div>
  )
}
