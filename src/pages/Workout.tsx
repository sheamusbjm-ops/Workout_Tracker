import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { ExercisePicker } from '../components/ExercisePicker'
import { ActionButton, Check, QuietButton, Row, Rows, Screen, Section } from '../components/kit'
import { DoneCheck } from '../components/DoneCheck'
import { commitTyping } from '../components/commitTyping'
import { NumberField } from '../components/NumberField'
import { useRestTimer } from '../components/RestTimer'
import { SetOptions } from '../components/SetOptions'
import { SetTable } from '../components/SetTable'
import { playDing } from '../components/sound'
import { useKeepTyping } from '../components/useKeepTyping'
import { useKeyboardLift } from '../components/useKeyboardLift'
import { db } from '../db/db'
import {
  addExerciseToWorkout, addSet, applyToWorkingSets, completeAllSets, deleteWorkout, finishWorkout, incompleteSetCount, lastPerformance,
  removeSet, removeWorkoutExercise, swapWorkoutExercise, updateSet,
} from '../db/session'
import { planReasons } from '../db/coachPlan'
import { useSettings } from '../db/settings'
import type { WorkoutSet } from '../db/types'
import { fmtDate, fmtDuration, fmtWeight, plural } from '../format'
import { fmtRange } from '../logic/fmtResult'
import { progressionHint, type ProgressionHint } from '../logic/progression'
import { formatClock, remainingSeconds } from '../logic/restTimer'
import { highRepWarning } from '../logic/rpe'
import { currentExercise, currentSet, openExerciseAfter, openSetAfter } from '../logic/workoutFocus'

function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(id) }, [ms])
  return now
}

const BACKFILL_AGE_MS = 12 * 3600_000
/** Two taps closer together than this are one tap: the second must not log the next set, or finish the workout. */
const DOUBLE_TAP_MS = 400

/** The exercise being worked on, so minimizing or reopening the app comes back to it. */
const FOCUS_KEY = 'workout-focus'
function savedFocus(workoutId: number): number | null {
  try {
    const f = JSON.parse(localStorage.getItem(FOCUS_KEY) ?? 'null') as { workout: number; exercise: number } | null
    return f?.workout === workoutId ? f.exercise : null
  } catch { return null }
}

export function Workout({ id }: { id: number }) {
  const settings = useSettings()
  const rest = useRestTimer()
  const now = useNow(15000)
  /** null = closed, 'add' = add an exercise, number = swap that workout exercise */
  const [picking, setPicking] = useState<null | 'add' | number>(null)
  /** the exercise and set being worked on; null = the first one with something left to do */
  const [weId, setWeId] = useState<number | null>(() => savedFocus(id))
  const [setId, setSetId] = useState<number | null>(null)
  const [undo, setUndo] = useState<{ weId: number; setId: number; n: number } | null>(null)
  const [note, setNote] = useState<{ text: string; problem: boolean } | null>(null)
  const [options, setOptions] = useState(false)
  /** the exercise just finished and left, while its checkmark shows; `at` makes each one a new animation */
  const [finished, setFinished] = useState<{ name: string; at: number } | null>(null)
  /** bumped when numbers change from outside the fields, so the fields reload */
  const [rev, setRev] = useState(0)
  /** last use of the main button, and of a set's check, to tell a double tap from two taps */
  const mainTap = useRef(0)
  const checkTap = useRef({ set: 0, at: 0 })
  const controls = useRef<HTMLDivElement>(null)
  useKeyboardLift(controls)
  useKeepTyping()
  const writing = useRef<Promise<unknown>>(Promise.resolve())

  const data = useLiveQuery(async () => {
    const workout = await db.workouts.get(id)
    if (!workout) return { workout: undefined, items: [] }
    const wes = await db.workout_exercises.where('workout_id').equals(id).sortBy('position')
    const exercises = await db.exercises.bulkGet(wes.map((w) => w.exercise_id))
    const plan = workout.split_day_id !== null
      ? await db.split_day_exercises.where('split_day_id').equals(workout.split_day_id).toArray() : []
    const items = await Promise.all(wes.map(async (we, i) => ({
      id: we.id,
      we,
      exercise: exercises[i],
      sets: await db.sets.where('workout_exercise_id').equals(we.id).sortBy('set_index'),
      prev: await lastPerformance(workout.profile_id, we.exercise_id, workout.started_at, workout.split_day_id),
      target: plan.find((p) => p.exercise_id === we.exercise_id),
    })))
    return { workout, items }
  }, [id])

  // Why the plan filled in these numbers. Read once: it depends only on what came before this workout.
  const started = data?.workout
  const [reasons, setReasons] = useState<Awaited<ReturnType<typeof planReasons>>>(null)
  const startedAt = started?.started_at, dayOf = started?.split_day_id, owner = started?.profile_id
  useEffect(() => {
    if (startedAt === undefined || owner === undefined) return
    let on = true
    void planReasons(owner, dayOf ?? null, startedAt).then((r) => { if (on) setReasons(r) })
    return () => { on = false }
  }, [owner, dayOf, startedAt])

  if (!data) return <Screen>{null}</Screen>
  const { workout, items } = data
  if (!workout) return <Screen><p className="pt-10">Workout not found. <a className="underline underline-offset-4" href="#/">Back to Train</a></p></Screen>

  const live = workout.ended_at === null
  /** a past workout being logged after the fact */
  const backfill = live && workout.started_at < now - BACKFILL_AGE_MS
  const timed = live && !backfill
  const item = currentExercise(items, weId)
  const at = item ? items.indexOf(item) : -1
  const { exercise, sets = [], prev, target, we } = item ?? {}
  const set = currentSet(sets, setId)
  const prevSet = set && prev?.sets[set.set_index]
  const cardio = !!exercise?.cardio
  const assisted = !!exercise?.is_assisted
  const unit = sets[0]?.unit ?? 'lb'
  const allSaved = sets.length > 0 && sets.every((s) => s.completed)
  const nextItem = item && openExerciseAfter(items, item.id)
  const doneSets = items.reduce((n, it) => n + it.sets.filter((s) => s.completed).length, 0)
  const step = unit === 'kg' ? settings.stepKg : settings.stepLb
  const increment = unit === 'kg'
    ? (exercise?.is_lower ? settings.incLowerKg : settings.incUpperKg)
    : (exercise?.is_lower ? settings.incLowerLb : settings.incUpperLb)
  const hint: ProgressionHint = target && prev && exercise && !cardio
    ? progressionHint({
      lastSets: prev.sets, repMin: target.rep_min, repMax: target.rep_max, isLower: exercise.is_lower, isAssisted: assisted,
      increments: { upperLb: settings.incUpperLb, lowerLb: settings.incLowerLb, upperKg: settings.incUpperKg, lowerKg: settings.incLowerKg },
    })
    : { kind: 'none' }
  const planNote = live && exercise && !cardio
    ? reasons?.lifts.get(exercise.id) ?? (reasons?.light ? 'A light week: fewer sets and about 10% less weight. Every rep should feel easy.' : null) : null
  // The current set's warning, or the one for the set just saved.
  const warnSet = [set, sets.find((s) => s.id === undo?.setId)].find((s) => s && highRepWarning(s, settings.highRepLimit, increment))
  const warning = !cardio && warnSet ? highRepWarning(warnSet, settings.highRepLimit, assisted ? -increment : increment) : null

  /** Store a change. The screen shows what is in storage, so a failed write never looks saved. */
  function write<T>(job: Promise<T>): Promise<T> {
    const p = job.catch((e: unknown) => {
      setNote({ text: 'That couldn’t be saved. Check that your phone has free space, then try again.', problem: true })
      setRev((r) => r + 1) // back to the stored numbers
      throw e
    })
    writing.current = p.catch(() => {})
    return p
  }

  function stayOn(exerciseId: number) {
    setWeId(exerciseId)
    try { localStorage.setItem(FOCUS_KEY, JSON.stringify({ workout: id, exercise: exerciseId })) } catch { /* only a convenience */ }
  }
  function goTo(exerciseId: number) {
    commitTyping()
    // Only for finished work: skipping ahead, or looking back at something already done, gets no checkmark.
    if (live && allSaved && item!.id !== exerciseId && items.find((i) => i.id === exerciseId)?.sets.some((s) => !s.completed)) {
      setFinished({ name: exercise?.name ?? 'Exercise', at: Date.now() })
    }
    stayOn(exerciseId); setSetId(null); setOptions(false); setNote(null)
    window.scrollTo(0, 0)
  }
  function pick(s: number) { commitTyping(); setSetId(s); setNote(null) }

  async function save(s: WorkoutSet) {
    if (!item) return
    commitTyping()
    await writing.current // a number typed a moment ago goes in first
    const fresh = await db.sets.get(s.id)
    if (!fresh) return
    if (cardio ? fresh.duration_seconds === null : fresh.reps === null) {
      setSetId(s.id)
      setNote({ text: cardio ? 'Add the minutes first.' : 'Add your reps first.', problem: true })
      return
    }
    await write(updateSet(s.id, { completed: true }))
    mainTap.current = Date.now() // the button is about to say something else
    setSetId(openSetAfter(sets, s.id)?.id ?? null)
    setUndo({ weId: item.id, setId: s.id, n: s.set_index + 1 })
    setNote({ text: `Set ${s.set_index + 1} saved`, problem: false })
    stayOn(item.id)
    if (timed) {
      navigator.vibrate?.(30)
      if (settings.setSound) playDing()
      if (!cardio) rest.start(exercise?.rest_seconds ?? settings.defaultRest)
    }
  }
  async function unsave(s: { id: number; n: number }) {
    commitTyping()
    await write(updateSet(s.id, { completed: false }))
    setSetId(s.id); setUndo(null)
    setNote({ text: `Set ${s.n} is no longer marked as done`, problem: false })
  }
  function toggle(s: WorkoutSet) {
    const again = checkTap.current.set === s.id && Date.now() - checkTap.current.at < DOUBLE_TAP_MS
    checkTap.current = { set: s.id, at: Date.now() }
    if (!again) void (s.completed ? unsave({ id: s.id, n: s.set_index + 1 }) : save(s))
  }
  async function undoLast() {
    if (!undo) return
    setWeId(undo.weId)
    await unsave({ id: undo.setId, n: undo.n })
    rest.stop()
  }

  async function finish() {
    commitTyping()
    await writing.current
    const open = await incompleteSetCount(id)
    if (open > 0 && !confirm(`${plural(open, 'set')} not marked as done will be left out. Finish workout?`)) return
    if (doneSets === 0 && !confirm('No sets are saved yet. Finish an empty workout?')) return
    await write(finishWorkout(id, backfill ? workout!.started_at + 3600_000 : Date.now()))
    rest.stop()
    localStorage.removeItem(FOCUS_KEY)
    window.location.hash = backfill ? `#/history/${id}` : `#/done/${id}/new`
  }
  async function discard() {
    if (!confirm('Discard this workout? Nothing from it will be saved.')) return
    await deleteWorkout(id)
    rest.stop()
    localStorage.removeItem(FOCUS_KEY)
    window.location.hash = '#/'
  }

  const main = ((): { label: string; run: () => void } | null => {
    if (!item) return { label: 'Add exercise', run: () => setPicking('add') }
    if (!set) return { label: 'Add set', run: () => void write(addSet(item.id, unit, !live)) }
    if (!set.completed) return { label: `Log set ${set.set_index + 1}`, run: () => void save(set) }
    const open = openSetAfter(sets, set.id)
    if (open) return { label: `Go to set ${open.set_index + 1}`, run: () => pick(open.id) }
    if (nextItem) return { label: 'Next exercise', run: () => goTo(nextItem.id) }
    if (!live) return at < items.length - 1 ? { label: 'Next exercise', run: () => goTo(items[at + 1].id) } : null
    return { label: backfill ? 'Save workout' : 'Finish workout', run: () => void finish() }
  })()

  function runMain() {
    const again = Date.now() - mainTap.current < DOUBLE_TAP_MS
    mainTap.current = Date.now()
    if (!again) main?.run()
  }

  return (
    <Screen dock="workout">
      {finished && <DoneCheck key={finished.at} name={finished.name} onEnd={() => setFinished(null)} />}
      <header className="sticky top-0 z-10 -mx-5 flex min-h-14 items-center gap-2 bg-ink px-3 pt-safe min-[390px]:-mx-6 min-[390px]:px-4">
        <a href={live ? '#/' : `#/history/${id}`} aria-label={live ? 'Minimize workout' : 'Back to history'} className="flex h-11 w-11 items-center justify-center">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d={live ? 'M5 9l7 7 7-7' : 'M15 5l-7 7 7 7'} /></svg>
        </a>
        <p className="min-w-0 flex-1 truncate">
          {workout.title}
          <span className="block truncate text-sm text-dim">
            {backfill ? `Logging ${fmtDate(workout.started_at)}` : live ? fmtDuration(now - workout.started_at) : `Editing ${fmtDate(workout.started_at)}`}
            {' · '}{plural(doneSets, 'set')} saved
          </span>
        </p>
        {live ? <button type="button" onClick={finish} className="min-h-11 rounded-lg px-3 font-semibold active:bg-raised">{backfill ? 'Save' : 'Finish'}</button>
          : <a href={`#/history/${id}`} className="flex min-h-11 items-center rounded-lg px-3 font-semibold active:bg-raised">Done</a>}
      </header>

      {backfill && (
        <div className="border-b border-line py-3 text-sm text-dim">
          Filled in from the session before this date. Change anything that was different, then save the sets you did.
          <QuietButton className="mt-3 w-full text-base text-soft" onClick={() => void write(completeAllSets(id))}>Save all filled-in sets</QuietButton>
        </div>
      )}

      {item && we && <>
        <div className="flex items-start gap-2 pt-4 pb-4">
          <div className="min-w-0 flex-1">
            <p className="text-dim">Exercise {at + 1} of {items.length}{set && ` · Set ${set.set_index + 1} of ${sets.length}`}</p>
            <h1 className="mt-0.5 text-2xl font-semibold leading-tight">{exercise?.name ?? 'Unknown exercise'}</h1>
            {(target || we.variant || assisted) && (
              <p className="mt-1 text-dim">
                {[target && !cardio && `Target ${fmtRange(target.rep_min, target.rep_max)} reps`, assisted && 'Weight is assistance', we.variant].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
          <div className="-mr-2 flex shrink-0">
            {([['Previous exercise', -1, 'M15 5l-7 7 7 7'], ['Next exercise', 1, 'M9 5l7 7-7 7']] as const).map(([label, d, path]) => (
              <button key={label} type="button" aria-label={label} disabled={!items[at + d]} onClick={() => goTo(items[at + d].id)}
                className="flex h-11 w-11 items-center justify-center disabled:opacity-25">
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={path} /></svg>
              </button>
            ))}
          </div>
        </div>

        {planNote && !allSaved && <p className="mb-4 text-sm text-dim"><a href="#/coach/plan" className="font-semibold text-soft">Your plan</a> · {planNote}</p>}
        {hint.kind !== 'none' && !planNote && !allSaved && (
          <div className="mb-4 flex items-center gap-3 text-sm">
            <p className="flex-1 text-dim">
              {hint.kind === 'increase' && <>You hit {target!.rep_max} or more on every set last time. {assisted ? 'Drop assistance to' : 'Go up to'} <span className="text-soft">{fmtWeight(hint.to)} {hint.unit}</span> for {target!.rep_min} or more.</>}
              {hint.kind === 'reps' && <>Top of the range on every set last time. Add a rep or some load.</>}
              {hint.kind === 'repeat' && <>Repeat {hint.weight !== null ? `${fmtWeight(hint.weight)} ${hint.unit}` : 'it'} and aim for {hint.repTarget} reps on every set.</>}
            </p>
            {hint.kind === 'increase' && live && sets.some((x) => !x.completed && x.type !== 'warmup' && x.weight !== hint.to) && (
              <QuietButton onClick={async () => { commitTyping(); await writing.current; await write(applyToWorkingSets(we.id, { weight: hint.to, reps: hint.repTarget })); setRev((r) => r + 1) }}>
                Apply
              </QuietButton>
            )}
          </div>
        )}

        {sets.length > 0 && (
          <SetTable sets={sets} previous={prev?.sets} current={set?.id} over={!live} cardio={cardio} assisted={assisted}
            onPick={pick} onToggle={toggle} />
        )}
        {!prev && <p className="pt-3 text-sm text-dim">First time logging this, so there is nothing to compare yet.</p>}
        {warning && warnSet && (
          <p role="alert" className="mt-3 rounded-lg bg-raised px-3 py-2 text-sm">
            Set {warnSet.set_index + 1}: {warning.reps} reps is above your limit of {warning.limit}. {assisted ? 'Use less assistance' : 'Add weight'}
            {warning.suggestedWeight !== null && ` (try ${fmtWeight(warning.suggestedWeight)} ${warnSet.unit})`} and aim for fewer reps.
          </p>
        )}

        <div className="mt-3 grid grid-cols-2 gap-2">
          <QuietButton onClick={async () => { commitTyping(); await writing.current; await write(addSet(we.id, unit, !live)) }}>Add set</QuietButton>
          <QuietButton aria-expanded={options} onClick={() => setOptions(!options)}>{options ? 'Hide options' : 'Options'}</QuietButton>
        </div>
        {options && (
          <div className="mt-3 space-y-5">
            {set && <SetOptions key={set.id} set={set} prev={prevSet} cardio={cardio}
              onChange={(c) => void write(updateSet(set.id, c))}
              onSame={async () => { commitTyping(); await writing.current; await write(updateSet(set.id, { weight: prevSet!.weight, unit: prevSet!.unit, reps: prevSet!.reps })); setRev((r) => r + 1) }}
              onRemove={() => { if (undo?.setId === set.id) setUndo(null); setSetId(null); void write(removeSet(set.id)) }} />}
            <Rows label="Exercise options">
              {exercise?.form_notes && (
                <li><details><summary className="flex min-h-13 cursor-pointer items-center">Form tips</summary><p className="pb-3 text-dim">{exercise.form_notes}</p></details></li>
              )}
              <Row title="Machine or variant" value={we.variant ?? 'Not set'} onClick={() => {
                const v = prompt('Machine or variant (e.g. "cable stack 2")', we.variant ?? '')
                if (v !== null) void write(db.workout_exercises.update(we.id, { variant: v.trim() || null }))
              }} />
              <Row title="Swap exercise" onClick={() => setPicking(we.id)} />
              <Row title="Remove exercise" onClick={() => {
                if (!confirm(`Remove ${exercise?.name ?? 'this exercise'} from this workout?`)) return
                setWeId(null); setSetId(null); setUndo(null); setOptions(false)
                void write(removeWorkoutExercise(we.id))
              }} />
            </Rows>
          </div>
        )}
      </>}

      <Section title="All exercises" aside={items.length > 0 ? 'Saved sets' : undefined}>
        <Rows>
          {items.map((it) => {
            const saved = it.sets.filter((s) => s.completed).length
            return <Row key={it.id} onClick={() => goTo(it.id)} title={<span className={it.id === item?.id ? 'font-semibold' : ''}>{it.exercise?.name ?? 'Unknown exercise'}</span>}
              value={<span className="flex items-center gap-2">{it.sets.length > 0 && saved === it.sets.length && <Check />}{saved} of {it.sets.length}</span>} />
          })}
          <Row title="Add exercise" onClick={() => setPicking('add')} />
        </Rows>
      </Section>

      <label className="mt-9 block">
        <span className="block pb-2 text-lg font-semibold">Notes</span>
        <textarea defaultValue={workout.notes} rows={2} key={workout.id}
          className="w-full rounded-xl bg-raised p-3 outline-none focus:ring-2 focus:ring-soft"
          onBlur={(e) => void write(db.workouts.update(id, { notes: e.target.value }))} />
      </label>
      {live && <button type="button" className="mt-5 min-h-11 w-full text-dim active:bg-raised" onClick={discard}>Discard workout</button>}

      <div ref={controls} className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-ink pb-safe">
        <div className="mx-auto max-w-xl px-5 pt-2 pb-3 min-[390px]:px-6">
          <RestRow />
          <p role="status" className={note?.problem ? 'pb-1 text-center text-sm' : 'sr-only'}>{note?.text}</p>
          {set && (
            <div key={`${set.id}:${rev}`} className={`mb-3 grid gap-2 ${cardio && exercise?.cardio !== 'distance' ? '' : 'grid-cols-[1.25fr_1fr]'}`}>
              {cardio ? <>
                <NumberField label="Minutes" value={set.duration_seconds === null ? null : Math.round(set.duration_seconds / 6) / 10} step={5} decimal placeholder="–" keep={!set.completed}
                  onCommit={(m) => { setNote(null); void write(updateSet(set.id, { duration_seconds: m === null ? null : Math.round(m * 60) })) }} />
                {exercise?.cardio === 'distance' && (
                  <NumberField label={`Distance, ${set.unit === 'kg' ? 'km' : 'mi'}`} value={set.distance} step={0.25} decimal placeholder="–" keep={!set.completed}
                    onCommit={(distance) => void write(updateSet(set.id, { distance }))} />
                )}
              </> : <>
                <NumberField label={`${assisted ? 'Assistance' : 'Weight'}, ${set.unit}`} value={set.weight} step={step} decimal placeholder={exercise?.equipment === 'bodyweight' ? 'BW' : '–'} keep={!set.completed}
                  onCommit={(weight) => void write(updateSet(set.id, { weight }))} />
                <NumberField label="Reps" value={set.reps} step={1} decimal={false} placeholder="–" keep={!set.completed}
                  onCommit={(reps) => { setNote(null); void write(updateSet(set.id, { reps })) }} />
              </>}
            </div>
          )}
          <div className="flex gap-2">
            {undo && <QuietButton className="min-h-14 shrink-0" aria-label={`Undo set ${undo.n}`} onClick={() => void undoLast()}>Undo</QuietButton>}
            {main && <ActionButton onClick={runMain}>{main.label}</ActionButton>}
            {!main && <a href={`#/history/${id}`} className="flex min-h-14 w-full items-center justify-center rounded-xl bg-raised font-semibold">Done editing</a>}
          </div>
        </div>
      </div>

      {picking !== null && (
        <ExercisePicker onClose={() => setPicking(null)}
          onPick={async (exerciseId) => {
            setPicking(null) // first, so a double tap can't add it twice
            if (picking === 'add') {
              await addExerciseToWorkout(id, exerciseId)
              const added = await db.workout_exercises.where('workout_id').equals(id).sortBy('position')
              if (added.length > 0) goTo(added.at(-1)!.id)
            } else {
              await swapWorkoutExercise(picking, exerciseId)
              setSetId(null); setUndo(null); setOptions(false)
            }
          }} />
      )}
    </Screen>
  )
}

/** Rest countdown inside the workout controls. Log set stays in the same place when it appears. */
function RestRow() {
  const { state, adjust, stop } = useRestTimer()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!state) return
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [state])
  if (!state) return null
  const left = remainingSeconds(state, now)
  return (
    <div className="mb-2 border-b border-line pb-2">
      <div className="flex items-center gap-2">
        <span className="flex-1">Rest <span role="timer" className="ml-1 text-xl font-semibold tabular-nums">{formatClock(left)}</span></span>
        <QuietButton className="px-3 tabular-nums" aria-label="15 seconds less rest" onClick={() => adjust(-15)}>−15</QuietButton>
        <QuietButton className="px-3 tabular-nums" aria-label="15 seconds more rest" onClick={() => adjust(15)}>+15</QuietButton>
        <QuietButton onClick={stop}>Skip</QuietButton>
      </div>
    </div>
  )
}
