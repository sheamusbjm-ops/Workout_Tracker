import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { ActionLink, Check, CoachTips, PinnedAction, QuietButton, ResultText, Rows, Screen, Section } from '../components/kit'
import { TYPE_LABEL } from '../components/SetTable'
import { db } from '../db/db'
import { MUSCLE_LABELS, type Muscle } from '../db/muscles'
import { emptyReview, recentReviews, saveReview } from '../db/review'
import { setWorkoutTimes } from '../db/session'
import { useSettings } from '../db/settings'
import { workoutRecap, type RecapRow } from '../db/train'
import type { LiftFeel, WorkoutReview, WorkoutSet } from '../db/types'
import { fmtDate, fmtDuration, fmtWeight, plural } from '../format'
import { coachTips, type CoachTip } from '../logic/coach'
import { fmtComparison } from '../logic/fmtResult'
import { summarize } from '../logic/stats'
import { useMuscleStats } from './Muscles'

/** Recap of a stored workout. `fresh` = opened straight after finishing, so Done leads back to Train. */
export function WorkoutDone({ id, fresh = false }: { id: number; fresh?: boolean }) {
  const data = useLiveQuery(async () => {
    const w = await db.workouts.get(id)
    if (!w) return null
    const history = await recentReviews(w.profile_id, 10)
    const feelIds = new Set(history.flatMap((r) => Object.keys(r.lift_feel ?? {}).map(Number)))
    const named = (await db.exercises.bulkGet([...feelIds])).filter((e) => e !== undefined)
    return {
      w, history, rows: await workoutRecap(id),
      review: (await db.workout_reviews.get(id)) ?? emptyReview(id, w.profile_id),
      names: new Map(named.map((e) => [e.id, e.name])),
    }
  }, [id])
  const stats = useMuscleStats()
  const { showCoach } = useSettings()
  const [now] = useState(() => Date.now())

  const tips = useMemo<CoachTip[]>(() => {
    if (!data) return []
    const low = stats ? [...stats.values()].filter((s) => s.avgWeek > 0 && s.avgWeek < 10 && s.thisWeek < 10 && s.share >= 5)
      .map((s) => MUSCLE_LABELS[s.muscle as Muscle] ?? s.muscle) : []
    return coachTips({ reviews: data.history, exerciseNames: data.names, lowVolumeMuscles: low, now })
  }, [data, stats, now])

  if (data === undefined) return <Screen>{null}</Screen>
  if (data === null) return <Screen><p className="pt-10">Workout not found. <a className="underline underline-offset-4" href="#/">Back to Train</a></p></Screen>
  const { w, review, rows } = data
  if (w.ended_at === null) {
    return <Screen><p className="pt-10">This workout isn’t finished yet. <a className="underline underline-offset-4" href={`#/workout/${id}`}>Open it</a></p></Screen>
  }

  const sets = rows.flatMap((r) => r.sets)
  const summary = summarize(rows.filter((r) => !r.exercise?.is_assisted).flatMap((r) => r.sets))
  const working = summarize(sets).workingSets
  const units = new Set(sets.filter((s) => s.weight !== null).map((s) => s.unit))
  const minutes = Math.round((w.ended_at - w.started_at) / 60000)
  const save = (c: Partial<WorkoutReview>) => saveReview(id, w.profile_id, c)
  const setMinutes = (m: number) => setWorkoutTimes(id, w.started_at, Math.max(1, m) * 60000)
  const lifts = rows.filter((r, i) => r.exercise && !r.exercise.cardio && rows.findIndex((x) => x.exercise?.id === r.exercise!.id) === i)
  const facts = [
    fmtDuration(w.ended_at - w.started_at), plural(working, 'working set'),
    // Adding pounds to kilos would make up a number.
    summary.volume > 0 && units.size === 1 && `${Math.round(summary.volume).toLocaleString()} ${[...units][0]} lifted`,
  ].filter(Boolean).join(' · ')

  return (
    <Screen dock="pinned">
      <p className="flex items-center gap-2 pt-7"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-soft text-ink"><Check className="h-4 w-4" /></span>Saved on this phone</p>
      <h1 className="mt-3 text-[1.75rem] font-semibold leading-tight">{w.title}</h1>
      <p className="mt-1.5 text-dim">{fmtDate(w.started_at)}</p>
      <p className="text-dim">{facts}</p>

      {rows.length > 0 && (
        <Section title="Previous vs. Current">
          <p className="pb-3 text-sm text-dim">Your heaviest saved set of each exercise, next to the heaviest from last time. Tap one to see every set.</p>
          <Rows>{rows.map((r) => <ExerciseResult key={r.weId} row={r} />)}</Rows>
          <a href={`#/workout/${id}`} className="mt-1 flex min-h-13 items-center text-dim underline underline-offset-4">Edit sets</a>
        </Section>
      )}

      <Section title="Duration">
        <div className="flex items-center gap-2">
          <QuietButton className="h-13 w-14 text-2xl" aria-label="5 minutes less" onClick={() => setMinutes(minutes - 5)}>−</QuietButton>
          <label className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-raised">
            <input type="number" inputMode="numeric" aria-label="Duration in minutes" key={minutes} defaultValue={minutes}
              className="h-13 w-20 bg-transparent text-right text-xl font-semibold tabular-nums outline-none"
              onBlur={(e) => { const m = parseInt(e.target.value, 10); if (Number.isFinite(m) && m !== minutes) void setMinutes(m) }} />
            <span className="flex-1 text-dim">min</span>
          </label>
          <QuietButton className="h-13 w-14 text-2xl" aria-label="5 minutes more" onClick={() => setMinutes(minutes + 5)}>+</QuietButton>
        </div>
      </Section>

      {/* Only the coach reads these answers. Ones given before stay saved. */}
      {showCoach && <>
      <Section title="Quick check-in" aside="Optional">
        <p className="pb-4 text-sm text-dim">Your answers help the coach tune your plan.</p>
        <div className="space-y-5">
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
        </div>
      </Section>

      {lifts.length > 0 && (
        <Section title="How did each lift feel?">
          <ul className="space-y-5">
            {lifts.map(({ exercise: e }) => e && (
              <li key={e.id}>
                <p className="mb-2">{e.name}</p>
                <Chips value={review.lift_feel?.[e.id] ?? null}
                  onChange={(v) => { const f = { ...review.lift_feel }; if (v) f[e.id] = v; else delete f[e.id]; void save({ lift_feel: f }) }}
                  options={[['easy', 'Easy'], ['solid', 'Solid'], ['grind', 'Grind'], ['pain', 'Hurt']] as [LiftFeel, string][]} />
              </li>
            ))}
          </ul>
        </Section>
      )}
      </>}

      <Section title="Anything else?">
        <textarea rows={2} defaultValue={review.notes} placeholder="Felt strong, tweaked my shoulder, gym music was terrible…"
          className="w-full rounded-xl bg-raised p-3 outline-none placeholder:text-dim focus:ring-2 focus:ring-soft"
          onBlur={(e) => e.target.value !== review.notes && save({ notes: e.target.value })} />
      </Section>

      {showCoach && <CoachTips tips={tips} />}

      <PinnedAction><ActionLink href={fresh ? '#/' : `#/history/${id}`}>Done</ActionLink></PinnedAction>
    </Screen>
  )
}

function ExerciseResult({ row }: { row: RecapRow }) {
  const { exercise, variant, sets, previous, current, change } = row
  const assisted = !!exercise?.is_assisted
  const unit = current?.unit ?? 'lb'
  const of = exercise?.cardio ? 'total' : 'heaviest'
  return (
    <li>
      <details className="group">
        <summary className="cursor-pointer list-none py-3 [&::-webkit-details-marker]:hidden">
          <span className="flex items-center justify-between gap-3">
            <span>{exercise?.name ?? 'Unknown exercise'}{variant && <span className="block text-sm text-dim">{variant}</span>}</span>
            <span aria-hidden className="text-dim transition-transform group-open:rotate-90">›</span>
          </span>
          <span className="mt-2 grid grid-cols-2 gap-4 tabular-nums">
            <span><span className="block text-sm text-dim">Previous {of}</span><ResultText result={previous} assisted={assisted} /></span>
            <span className="text-right"><span className="block text-sm text-dim">Current {of}</span><span className="font-semibold"><ResultText result={current} assisted={assisted} /></span></span>
          </span>
          {current && <span className="mt-1 block text-right text-sm text-dim">{fmtComparison(change, unit, assisted)}</span>}
        </summary>
        <ol className="pb-3" aria-label={`Every set of ${exercise?.name ?? 'this exercise'}`}>
          {sets.map((s) => <SetLine key={s.id} s={s} cardio={!!exercise?.cardio} assisted={assisted} />)}
        </ol>
      </details>
    </li>
  )
}

function SetLine({ s, cardio, assisted }: { s: WorkoutSet; cardio: boolean; assisted: boolean }) {
  const value = cardio
    ? `${s.duration_seconds !== null ? `${Math.round(s.duration_seconds / 6) / 10} min` : '–'}${s.distance !== null ? ` · ${fmtWeight(s.distance)} ${s.unit === 'kg' ? 'km' : 'mi'}` : ''}`
    : `${fmtWeight(s.weight)}${s.weight !== null ? ` ${s.unit}${assisted ? ' assist' : ''}` : ''} × ${s.reps ?? '–'}`
  const notes = [s.type !== 'normal' && TYPE_LABEL[s.type], s.rpe !== null && `RPE ${s.rpe}`, !s.completed && 'not marked as done'].filter(Boolean).join(', ')
  return (
    <li className="flex min-h-9 items-center justify-between gap-3 tabular-nums">
      <span className="text-dim">Set {s.set_index + 1}{notes && ` · ${notes}`}</span><span>{value}</span>
    </li>
  )
}

function Chips<T extends string | number>({ label, value, options, onChange }: {
  label?: string; value: T | null; options: [T, string][]; onChange: (v: T | null) => void
}) {
  return (
    <div role="group" aria-label={label}>
      {label && <p className="mb-2">{label}</p>}
      <div className="flex flex-wrap gap-2">
        {options.map(([v, l]) => (
          <button key={String(v)} type="button" aria-pressed={value === v}
            onClick={() => onChange(value === v ? null : v)}
            className={`min-h-11 rounded-lg px-4 ${value === v ? 'bg-soft font-semibold text-ink' : 'bg-raised active:brightness-125'}`}>
            {l}
          </button>
        ))}
      </div>
    </div>
  )
}
