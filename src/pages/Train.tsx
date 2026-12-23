import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { getActiveProfile } from '../db/profile'
import { DEFAULT_NAME } from '../db/profileDefaults'
import { activeWorkout, startWorkout } from '../db/session'
import { nextSplitDay } from '../logic/nextSession'
import { Page } from '../components/Page'
import { Button } from '../components/ui'
import { BackupPrompt } from '../components/DataSection'
import { InstallHint } from '../components/InstallHint'
import { fmtDuration } from '../format'
import { daysAgoLabel, startOfWeek, todayIndex, trainedDays, weekStreak } from '../logic/week'
import { ExerciseIcon } from '../components/ExerciseIcon'
import { exerciseIcon as exerciseHasIcon } from '../logic/exerciseIcon'
import { BodyFigure } from '../components/BodyMap'
import { MUSCLE_LABELS, type Muscle } from '../db/muscles'
import { fatigueStep, useMuscleStats } from './Muscles'
import type { Exercise } from '../db/types'
import { QUOTES, quoteIndexForDay } from '../logic/quotes'
import { recentReviews } from '../db/review'
import { coachTips } from '../logic/coach'
import { CoachAvatar } from '../components/CoachAvatar'
import { CoachHome } from '../components/CoachHome'
import { CoachCard } from './WorkoutDone'

const TITLE = <span className="font-serif text-4xl font-semibold tracking-tight">SHEA</span>

export function Train() {
  const [showAll, setShowAll] = useState(false)
  const data = useLiveQuery(async () => {
    const profile = await getActiveProfile()
    if (!profile) return null
    const active = await activeWorkout(profile.id)
    const days = profile.split_id
      ? await db.split_days.where('split_id').equals(profile.split_id).sortBy('position') : []
    const dayIds = new Set(days.map((d) => d.id))
    const last = await db.workouts
      .where('[profile_id+started_at]').between([profile.id, -Infinity], [profile.id, Infinity])
      .reverse()
      .filter((w) => w.ended_at !== null && w.split_day_id !== null && dayIds.has(w.split_day_id))
      .first()
    const counts = await Promise.all(days.map((d) => db.split_day_exercises.where('split_day_id').equals(d.id).count()))
    const now = Date.now()
    const recent = await db.workouts
      .where('[profile_id+started_at]').between([profile.id, startOfWeek(now)], [profile.id, Infinity])
      .filter((w) => w.ended_at !== null).toArray()
    const lastAny = await db.workouts
      .where('[profile_id+started_at]').between([profile.id, -Infinity], [profile.id, Infinity])
      .reverse().filter((w) => w.ended_at !== null).first()
    const week = trainedDays(recent.map((w) => w.started_at), now)
    const next = nextSplitDay(days, last?.split_day_id)
    const nextRows = next ? await db.split_day_exercises.where('split_day_id').equals(next.id).sortBy('position') : []
    const nextExercises = (await db.exercises.bulkGet(nextRows.map((r) => r.exercise_id))).filter((e) => e !== undefined)
    const nextSets = nextRows.reduce((a, r) => a + r.target_sets, 0)
    const yearAgo = now - 400 * 86400_000
    const starts = (await db.workouts.where('[profile_id+started_at]').between([profile.id, yearAgo], [profile.id, Infinity])
      .filter((w) => w.ended_at !== null).toArray()).map((w) => w.started_at)
    return { profile, active, days, counts, next, now, week, lastAny, nextExercises, nextSets, streak: weekStreak(starts, now) }
  }, [])

  if (!data) return <Page title={TITLE}><p className="text-zinc-400">Loading…</p></Page>
  const { profile, active, days, counts, next, now, week, lastAny, nextExercises, nextSets, streak } = data

  async function start(dayId: number | null) {
    const id = await startWorkout(profile.id, dayId)
    window.location.hash = `#/workout/${id}`
  }

  const shownName = profile.name === DEFAULT_NAME ? 'Profile' : profile.name
  const who = (
    <a href="#/profile" aria-label="Your profile" className="flex min-h-11 max-w-[45%] items-center gap-2 rounded-full bg-zinc-900 py-1 pl-1 pr-4 text-sm">
      <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-700 font-semibold">{shownName.slice(0, 1).toUpperCase()}</span>
      <span className="truncate">{shownName}</span>
    </a>
  )

  if (active) {
    return (
      <Page title={TITLE} action={who}>
        <a href={`#/workout/${active.id}`} className="block rounded-2xl bg-zinc-100 px-6 py-6 text-zinc-950">
          <span className="block text-sm font-medium uppercase tracking-wide">Workout in progress</span>
          <span className="block text-3xl font-bold">Resume {active.title}</span>
          <span className="block text-sm">Started {fmtDuration(now - active.started_at)} ago</span>
        </a>
      </Page>
    )
  }

  return (
    <Page title={TITLE} action={who}>
      <QuoteLine />
      {profile.interview_done_at === null && <InterviewCard />}
      {next ? (
        <NextCard label={next.label} exercises={nextExercises} sets={nextSets} prefilled={lastAny !== undefined} onStart={() => start(next.id)} />
      ) : (
        <p className="rounded-xl bg-zinc-900 p-4">Your split has no days yet. <a className="text-amber-200" href="#/splits">Set one up</a>.</p>
      )}

      <div className="mt-3 grid grid-cols-3 gap-2">
        <Tile value={String(streak)} label={streak === 1 ? 'week in a row' : 'weeks in a row'} />
        <Tile value={`${week.filter(Boolean).length}/${profile.training_days ?? (days.length || '–')}`} label="workouts this week" />
        <Tile value={lastAny ? shortAgo(lastAny.started_at, now) : '–'} label="since last workout" />
      </div>

      <WeekStrip week={week} today={todayIndex(now)} last={lastAny ? `${lastAny.title} · ${daysAgoLabel(lastAny.started_at, now)}` : null} />
      <RecoveryCard />
      <CoachHome />
      <HomeCoach profileId={profile.id} />
      <div className="mt-3 empty:hidden"><BackupPrompt /></div>
      <div className="mt-3 empty:hidden"><InstallHint /></div>


      <Button className="mt-3 w-full" onClick={() => setShowAll(!showAll)}>
        {showAll ? 'Hide other days' : 'Do a different day'}
      </Button>
      {showAll && (
        <ul className="mt-2 space-y-2">
          {days.map((d, i) => (
            <li key={d.id}>
              <Button className="w-full text-left" onClick={() => start(d.id)}>{d.label} · {counts[i]} exercises</Button>
            </li>
          ))}
          <li><Button className="w-full text-left" onClick={() => start(null)}>Empty workout</Button></li>
        </ul>
      )}
      <a href="#/splits" className="mt-3 flex min-h-12 items-center justify-center rounded-xl text-zinc-300">
        Edit split and days
      </a>
    </Page>
  )
}


const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

function WeekStrip({ week, today, last }: { week: boolean[]; today: number; last: string | null }) {
  const count = week.filter(Boolean).length
  return (
    <section aria-label="This week" className="mt-4 rounded-2xl bg-zinc-900 px-4 py-3">
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">This week</span>
        <span className="text-zinc-400">{count === 1 ? '1 workout' : `${count} workouts`}</span>
      </div>
      <ol className="mt-3 grid grid-cols-7 gap-1 text-center text-[11px] text-zinc-500">
        {week.map((done, i) => (
          <li key={i} className="flex flex-col items-center gap-1.5">
            <span aria-label={done ? 'trained' : 'rest'}
              className={`h-2.5 w-2.5 rounded-full ${done ? 'bg-zinc-100' : i === today ? 'ring-1 ring-zinc-400' : 'bg-zinc-800'}`} />
            <span className={i === today ? 'text-zinc-200' : ''}>{DAY_LETTERS[i]}</span>
          </li>
        ))}
      </ol>
      {last && <p className="mt-3 border-t border-zinc-800 pt-2 text-xs text-zinc-400">Last: {last}</p>}
    </section>
  )
}

function NextCard({ label, exercises, sets, prefilled, onStart }: { label: string; exercises: Exercise[]; sets: number; prefilled: boolean; onStart: () => void }) {
  const stats = useMuscleStats()
  const muscles = [...new Set(exercises.map((e) => e.primary_muscle).filter(Boolean))]
  const tired = stats ? muscles.map((m) => stats.get(m)).filter((s) => s && s.recovery < 70) : []
  const icons = exercises.filter((e) => e.name)
  return (
    <section className="relative overflow-hidden rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-800 via-zinc-900 to-zinc-950 p-5">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-amber-500/25 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-10 h-48 w-48 rounded-full bg-sky-500/10 blur-3xl" />
      <p className="relative text-xs font-medium uppercase tracking-[0.2em] text-amber-200">Up next</p>
      <h2 className="relative mt-1 text-4xl font-bold tracking-tight">{label}</h2>
      <p className="relative mt-1 text-sm text-zinc-400">{exercises.length} exercises · {sets} sets{prefilled && ' · pre-filled from last time'}</p>
      {icons.length > 0 && (
        <ul className="relative mt-4 flex flex-wrap gap-2" aria-label="Exercises">
          {icons.slice(0, 8).map((e) => (
            <li key={e.id} title={e.name}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-zinc-950/70 ring-1 ring-zinc-700">
              <ExerciseIcon name={e.name} className="h-6 w-6" />
              {!exerciseHasIcon(e.name) && <span className="text-xs font-semibold text-zinc-300">{initials(e.name)}</span>}
            </li>
          ))}
          {icons.length > 8 && <li className="flex h-11 items-center px-2 text-sm text-zinc-400">+{icons.length - 8}</li>}
        </ul>
      )}
      <p className="relative mt-3 text-sm text-zinc-300">
        {!stats ? '\u00a0' : tired.length === 0 ? 'Everything this day hits is recovered.'
          : `Still recovering: ${tired.map((t) => `${MUSCLE_LABELS[t!.muscle as Muscle]} ${t!.recovery}%`).join(', ')}`}
      </p>
      <button type="button" onClick={onStart}
        className="relative mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-zinc-100 text-lg font-semibold text-zinc-950 active:bg-zinc-300">
        Start workout
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </button>
    </section>
  )
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-zinc-900 px-3 py-3">
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      <div className="text-xs leading-tight text-zinc-400">{label}</div>
    </div>
  )
}

function RecoveryCard() {
  const stats = useMuscleStats()
  if (!stats) return null
  const all = [...stats.values()]
  const fresh = all.filter((s) => s.recovery >= 90).length
  const sore = all.filter((s) => s.recovery < 90).sort((a, b) => a.recovery - b.recovery).slice(0, 3)
  const level = (m: string) => fatigueStep(stats.get(m)?.recovery ?? 100)
  const go = () => { window.location.hash = '#/progress' }
  return (
    <a href="#/progress" className="mt-3 flex items-center gap-3 rounded-2xl bg-zinc-900 p-3 active:bg-zinc-800">
      <div className="grid w-28 shrink-0 grid-cols-2 gap-1" aria-hidden>
        <BodyFigure side="front" level={level} selected={null} onSelect={go} label="Front" compact />
        <BodyFigure side="back" level={level} selected={null} onSelect={go} label="Back" compact />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs uppercase tracking-wide text-zinc-500">Recovery</p>
        <p className="text-lg font-semibold">{fresh} of {all.length} muscles fresh</p>
        <p className="truncate text-sm text-zinc-400">
          {sore.length ? sore.map((s) => `${MUSCLE_LABELS[s.muscle as Muscle]} ${s.recovery}%`).join(' · ') : 'All recovered. Go lift.'}
        </p>
        <p className="mt-1 text-sm text-amber-200">Open muscle map ›</p>
      </div>
    </a>
  )
}

/** Shown after "Finish later". */
function InterviewCard() {
  return (
    <a href="#/interview" className="mb-3 flex items-center gap-3 rounded-2xl bg-zinc-900 p-3 active:bg-zinc-800">
      <CoachAvatar size={44} />
      <span className="flex-1">
        <span className="block font-medium">Finish your interview with SHEA</span>
        <span className="block text-sm text-zinc-400">A few more answers and I can coach you properly.</span>
      </span>
      <span className="text-zinc-500" aria-hidden>›</span>
    </a>
  )
}

function initials(name: string) {
  return name.split(/\s+/).filter((w) => /^[a-z]/i.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join('')
}

function shortAgo(then: number, now: number) {
  const l = daysAgoLabel(then, now)
  return l === 'today' ? 'Today' : l === 'yesterday' ? '1 day' : l.replace(' days ago', ' days')
}

function QuoteLine() {
  const [i, setI] = useState(() => quoteIndexForDay(Date.now()))
  const q = QUOTES[i]
  return (
    <button type="button" onClick={() => setI((i + 1) % QUOTES.length)} aria-label="Next quote"
      className="-mt-2 mb-4 block w-full text-left">
      <span className="block font-serif text-lg italic leading-snug text-zinc-200">“{q.text}”</span>
      {q.by !== 'Unknown' && <span className="mt-0.5 block text-xs uppercase tracking-wide text-zinc-500">{q.by}</span>}
    </button>
  )
}

function HomeCoach({ profileId }: { profileId: number }) {
  const data = useLiveQuery(async () => {
    const reviews = await recentReviews(profileId, 10)
    const ids = [...new Set(reviews.flatMap((r) => Object.keys(r.lift_feel ?? {}).map(Number)))]
    const named = (await db.exercises.bulkGet(ids)).filter((e) => e !== undefined)
    return { reviews, names: new Map(named.map((e) => [e!.id, e!.name])) }
  }, [profileId])
  const [now] = useState(() => Date.now())
  if (!data) return null
  const tips = coachTips({ reviews: data.reviews, exerciseNames: data.names, now }).filter((t) => t.tone !== 'good')
  return <CoachCard tips={tips} limit={2} />
}
