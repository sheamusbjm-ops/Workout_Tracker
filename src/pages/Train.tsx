import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { BodyFigure } from '../components/BodyMap'
import { CoachAvatar } from '../components/CoachAvatar'
import { BackupPrompt } from '../components/DataSection'
import { ExerciseIcon } from '../components/ExerciseIcon'
import { InstallHint } from '../components/InstallHint'
import { ActionButton, ActionLink, cardClass, Eyebrow, Hero } from '../components/kit'
import { Page } from '../components/Page'
import { useToday } from '../components/useToday'
import { weekOpened } from '../db/coach'
import { db } from '../db/db'
import { MUSCLE_LABELS, type Muscle } from '../db/muscles'
import { getActiveProfile } from '../db/profile'
import { DEFAULT_NAME } from '../db/profileDefaults'
import { recentReviews } from '../db/review'
import { activeWorkout, startWorkout } from '../db/session'
import { planAt } from '../db/coachPlan'
import { planWeek, weekPlans } from '../logic/coachPlan'
import { useSettings } from '../db/settings'
import { sessionPreview } from '../db/train'
import type { Exercise, Workout } from '../db/types'
import { fmtDuration, plural } from '../format'
import { coachTips } from '../logic/coach'
import { addWeeks, lastFullWeek, type CoachPlan } from '../logic/coachData'
import { exerciseIcon } from '../logic/exerciseIcon'
import { initials, readyLine, sinceTile } from '../logic/home'
import { nextSplitDay } from '../logic/nextSession'
import { QUOTES, quoteIndexForDay } from '../logic/quotes'
import { daysAgoLabel, startOfWeek, todayIndex, trainedDays, weekStreak } from '../logic/week'
import { fatigueStep, useMuscleStats } from './Muscles'

const rowClass = `${cardClass} mt-3 flex min-h-16 w-full items-center gap-3 text-left active:brightness-125`

/** What both Train layouts show. undefined while loading. */
export function useTrainHome(today: string) {
  return useLiveQuery(async () => {
    const profile = await getActiveProfile()
    if (!profile) return null
    const now = Date.now()
    const active = await activeWorkout(profile.id)
    const days = profile.split_id
      ? await db.split_days.where('split_id').equals(profile.split_id).sortBy('position') : []
    const dayIds = new Set(days.map((d) => d.id))
    const finished = () => db.workouts
      .where('[profile_id+started_at]').between([profile.id, -Infinity], [profile.id, Infinity])
      .reverse().filter((w) => w.ended_at !== null)
    const lastOfSplit = await finished().and((w) => w.split_day_id !== null && dayIds.has(w.split_day_id)).first()
    const lastAny = await finished().first()
    const counts = await Promise.all(days.map((d) => db.split_day_exercises.where('split_day_id').equals(d.id).count()))
    const starts = (await db.workouts.where('[profile_id+started_at]').between([profile.id, now - 400 * 86_400_000], [profile.id, Infinity])
      .filter((w) => w.ended_at !== null).toArray()).map((w) => w.started_at)
    const next = nextSplitDay(days, lastOfSplit?.split_day_id)
    const preview = next && !active ? await sessionPreview(profile.id, next.id, profile.unit, now) : null
    return {
      profile, active, days, counts, next, preview, now, plan: await planAt(profile.id, now), streak: weekStreak(starts, now),
      week: trainedDays(starts.filter((t) => t >= startOfWeek(now)), now),
      last: lastAny ? { title: lastAny.title, ago: daysAgoLabel(lastAny.started_at, now) } : null,
    }
  }, [today])
}

export function Train() {
  const { showCoach, showGym } = useSettings()
  const [choosing, setChoosing] = useState(false)
  const [starting, setStarting] = useState(false)
  const home = useTrainHome(useToday())

  if (!home) return <Page title="SHEA">{null}</Page>
  const { profile, active, days, counts, next, preview, now, plan, streak, week, last } = home

  async function start(dayId: number | null) {
    if (starting) return // a double tap must not open two workouts
    setStarting(true)
    try { window.location.hash = `#/workout/${await startWorkout(profile.id, dayId)}` } catch (e) { setStarting(false); throw e }
  }

  const since = sinceTile(last?.ago ?? null)
  return (
    <Page title="SHEA" action={<Links gym={showGym} name={profile.name === DEFAULT_NAME ? 'Profile' : profile.name} />}>
      <Quote />
      {active ? <InProgress workout={active} now={now} /> : (
        <Hero>
          <Eyebrow>Up next</Eyebrow>
          {next && preview
            ? <Next label={next.label} dayId={next.id} exercises={preview.rows.map((r) => r.exercise)} sets={preview.sets} filled={plan ? 'set by your plan' : preview.rows.some((r) => r.previous) ? 'pre-filled from last time' : null} />
            : <><HeroTitle>No routine yet</HeroTitle><p className="mt-1 text-dim">Your split has no days. <a className="text-soft underline underline-offset-4" href="#/splits">Set one up</a>, or start an empty workout.</p></>}
          <ActionButton className="mt-4 gap-3" disabled={starting} onClick={() => start(next?.id ?? null)}>{next ? 'Start workout' : 'Start empty workout'}<Arrow /></ActionButton>
        </Hero>
      )}
      {showCoach && !active && profile.interview_done_at === null && (
        <CoachRow href="#/interview" title="Finish your interview with SHEA" note="A few more answers and I can coach you properly." />
      )}

      <div className="mt-3 grid grid-cols-3 gap-2">
        <Tile value={String(streak)} label={streak === 1 ? 'week in a row' : 'weeks in a row'} />
        <Tile value={`${week.filter(Boolean).length}/${profile.training_days ?? (days.length || '–')}`} label="workouts this week" />
        <Tile {...since} />
      </div>
      <Week week={week} last={last && `${last.title} · ${last.ago[0].toUpperCase()}${last.ago.slice(1)}`} />
      <Recovery />
      {showCoach && <>{plan && <PlanRow plan={plan} now={now} />}<Coach profileId={profile.id} /><Tips profileId={profile.id} /></>}
      <BackupPrompt />
      <InstallHint />

      {!active && <>
        <button type="button" aria-expanded={choosing} onClick={() => setChoosing(!choosing)} className="mt-3 min-h-13 w-full rounded-xl border border-line bg-raised px-4 font-medium active:brightness-125">
          {choosing ? 'Hide other days' : 'Do a different day'}
        </button>
        {choosing && (
          <ul className="mt-2 divide-y divide-line rounded-2xl bg-raised px-4">
            {days.map((d, i) => <Day key={d.id} disabled={starting} onClick={() => start(d.id)} title={d.label} note={plural(counts[i], 'exercise')} />)}
            {next && <Day disabled={starting} onClick={() => start(null)} title="Empty workout" />}
          </ul>
        )}
      </>}
      <a href="#/splits" className="mt-2 flex min-h-12 items-center justify-center text-dim">Edit split and days</a>
    </Page>
  )
}

function Links({ name, gym }: { name: string; gym: boolean }) {
  return (
    <nav aria-label="You" className="flex min-w-0 items-center gap-1 text-sm">
      {gym && <a href="#/gym" className="flex min-h-11 shrink-0 items-center px-2">My Gym</a>}
      <a href="#/profile" aria-label="Your profile" className="flex min-h-11 min-w-0 items-center gap-2 rounded-full bg-raised py-1 pr-3.5 pl-1.5 font-semibold">
        <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-line">{name.slice(0, 1).toUpperCase()}</span>
        <span className="max-w-24 truncate">{name}</span>
      </a>
    </nav>
  )
}

function Quote() {
  const [i, setI] = useState(() => quoteIndexForDay(Date.now()))
  const q = QUOTES[i]
  return (
    <button type="button" onClick={() => setI((i + 1) % QUOTES.length)} aria-label="Next quote" className="mb-3 block min-h-11 w-full text-left">
      <span className="block font-title text-lg italic leading-snug">“{q.text}”</span>
      {q.by !== 'Unknown' && <span className="mt-0.5 block text-sm text-dim">{q.by}</span>}
    </button>
  )
}

const HeroTitle = ({ children }: { children: ReactNode }) => <h2 className="mt-1.5 text-4xl font-bold tracking-tight">{children}</h2>
const Arrow = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 12h16M14 6l6 6-6 6" /></svg>
)

/** An unfinished workout always comes first. */
function InProgress({ workout, now }: { workout: Workout; now: number }) {
  const sets = useLiveQuery(async () => {
    const wes = await db.workout_exercises.where('workout_id').equals(workout.id).primaryKeys()
    const all = await db.sets.where('workout_exercise_id').anyOf(wes).toArray()
    return { saved: all.filter((s) => s.completed).length, total: all.length }
  }, [workout.id])
  const age = now - workout.started_at
  return (
    <Hero>
      <Eyebrow>Workout in progress</Eyebrow>
      <HeroTitle>{workout.title}</HeroTitle>
      <p className="mt-1 text-sm text-dim">{age < 60_000 ? 'Just started' : `Started ${fmtDuration(age)} ago`}{sets && ` · ${sets.saved} of ${plural(sets.total, 'set')} saved`}</p>
      <ActionLink className="mt-4 gap-3" href={`#/workout/${workout.id}`}>Resume workout<Arrow /></ActionLink>
    </Hero>
  )
}

function Next({ label, dayId, exercises, sets, filled }: { label: string; dayId: number; exercises: Exercise[]; sets: number; filled: string | null }) {
  const stats = useMuscleStats()
  const muscles = [...new Set(exercises.map((e) => e.primary_muscle).filter(Boolean))]
    .flatMap((m) => { const s = stats?.get(m); return s ? [{ name: MUSCLE_LABELS[m as Muscle], recovery: s.recovery }] : [] })
  return <>
    <HeroTitle>{label}</HeroTitle>
    {exercises.length === 0
      ? <p className="mt-1 text-dim">This day has no exercises yet. <a className="text-soft underline underline-offset-4" href={`#/day/${dayId}`}>Add some</a>.</p>
      : <p className="mt-1 text-[0.8125rem] text-dim min-[390px]:text-sm">{plural(exercises.length, 'exercise')} · {plural(sets, 'set')}{filled && ` · ${filled}`}</p>}
    <ul className="mt-4 flex flex-wrap gap-[5px] empty:hidden min-[390px]:gap-2" aria-label="Exercises">
      {exercises.slice(0, 8).map((e, i) => (
        <li key={i} title={e.name} className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-ink">
          <ExerciseIcon name={e.name} className="h-6 w-6" />
          {!exerciseIcon(e.name) && <span aria-hidden className="text-xs font-semibold">{initials(e.name)}</span>}
          <span className="sr-only">{e.name}</span>
        </li>
      ))}
      {exercises.length > 8 && <li className="flex h-11 items-center px-2 text-sm text-dim">+{exercises.length - 8}</li>}
    </ul>
    <p className="mt-3 min-h-5 text-sm text-dim">{readyLine(muscles)}</p>
  </>
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-raised p-3">
      <div className="text-2xl font-bold tracking-tight tabular-nums">{value}</div>
      <div className="mt-0.5 text-xs leading-snug text-dim">{label}</div>
    </div>
  )
}

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function Week({ week, last }: { week: boolean[]; last: string | null }) {
  const now = todayIndex(Date.now())
  return (
    <section aria-label="This week" className={`${cardClass} mt-3 text-sm`}>
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">This week</h2>
        <span className="text-dim">{plural(week.filter(Boolean).length, 'workout')}</span>
      </div>
      <ol className="mt-3 grid grid-cols-7 text-center text-xs text-dim">
        {week.map((trained, i) => (
          <li key={i} aria-label={`${DAY_NAMES[i]}, ${trained ? 'trained' : i > now ? 'to come' : 'no workout'}`} className="flex flex-col items-center gap-1.5">
            <span aria-hidden className={`h-3 w-3 rounded-full ${trained ? 'bg-done' : i === now ? '' : 'bg-line'} ${i === now ? 'ring-2 ring-soft' : ''}`} />
            <span aria-hidden className={i === now ? 'font-bold text-soft' : ''}>{DAY_LETTERS[i]}</span>
          </li>
        ))}
      </ol>
      {last && <p className="mt-3 border-t border-line pt-3 text-dim">Last workout · {last}</p>}
    </section>
  )
}

function Recovery() {
  const stats = useMuscleStats()
  if (!stats) return null
  const all = [...stats.values()]
  const sore = all.filter((s) => s.recovery < 90).sort((a, b) => a.recovery - b.recovery)
  const level = (m: string) => fatigueStep(stats.get(m)?.recovery ?? 100)
  const go = () => { window.location.hash = '#/progress' }
  return (
    <a href="#/progress" className={`${cardClass} mt-3 flex items-center gap-3 active:brightness-125`}>
      <div className="grid w-28 shrink-0 grid-cols-2 gap-1" aria-hidden>
        <BodyFigure side="front" level={level} selected={null} onSelect={go} label="Front" compact />
        <BodyFigure side="back" level={level} selected={null} onSelect={go} label="Back" compact />
      </div>
      <div className="min-w-0 flex-1">
        <Eyebrow>Recovery</Eyebrow>
        <p className="mt-1 text-lg font-semibold leading-snug">{all.length - sore.length} of {all.length} muscles fresh</p>
        <p className="mt-0.5 text-sm text-dim">{sore.length ? sore.slice(0, 2).map((s) => `${MUSCLE_LABELS[s.muscle as Muscle]} ${s.recovery}%`).join(' · ') : 'All recovered. Go lift.'}</p>
        <p className="mt-1.5 text-sm font-semibold">Open muscle map ›</p>
      </div>
    </a>
  )
}

function CoachRow({ href, title, note }: { href: string; title: string; note: string }) {
  return (
    <a href={href} className={rowClass}>
      <CoachAvatar size={44} />
      <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="block text-sm text-dim">{note}</span></span>
      <span aria-hidden className="text-dim">›</span>
    </a>
  )
}

export function planRowTitle(plan: CoachPlan, now: number): string {
  const week = planWeek(plan, now)
  return `Week ${week} of ${plan.weeks}: ${weekPlans(plan, () => '')[week - 1].title.toLowerCase()}`
}

function PlanRow({ plan, now }: { plan: CoachPlan; now: number }) {
  return (
    <a href="#/coach/plan" className={rowClass}>
      <span className="min-w-0 flex-1"><span className="block font-semibold">{planRowTitle(plan, now)}</span><span className="block text-sm text-dim">Your plan, and why each weight changes</span></span>
      <span aria-hidden className="text-dim">›</span>
    </a>
  )
}

/** Is there a weekly summary of last week that hasn't been opened? */
export function useReviewReady(profileId: number) {
  const [now] = useState(() => Date.now())
  return useLiveQuery(async () => {
    const week = lastFullWeek(now)
    const trained = await db.workouts.where('[profile_id+started_at]')
      .between([profileId, week], [profileId, addWeeks(week, 1)], true, false).filter((w) => w.ended_at !== null).count()
    return trained > 0 && !(await weekOpened(profileId, week))
  }, [profileId, now])
}

/** Way in to the coach. */
function Coach({ profileId }: { profileId: number }) {
  return useReviewReady(profileId)
    ? <CoachRow href="#/coach/week" title="Your weekly review is ready" note="What went well and what to change" />
    : <CoachRow href="#/coach" title="Talk to SHEA" note="Ask about your training" />
}

/** The two things the coach would bring up today. */
export function useHomeTips(profileId: number) {
  const [now] = useState(() => Date.now())
  return useLiveQuery(async () => {
    const reviews = await recentReviews(profileId, 10)
    const ids = [...new Set(reviews.flatMap((r) => Object.keys(r.lift_feel ?? {}).map(Number)))]
    const named = (await db.exercises.bulkGet(ids)).filter((e) => e !== undefined)
    return coachTips({ reviews, exerciseNames: new Map(named.map((e) => [e.id, e.name])), now }).filter((t) => t.tone !== 'good').slice(0, 2)
  }, [profileId, now])
}

function Tips({ profileId }: { profileId: number }) {
  const tips = useHomeTips(profileId)
  if (!tips?.length) return null
  return (
    <section className={`${cardClass} mt-3`}>
      <h2 className="font-semibold">From SHEA</h2>
      <ul className="mt-2 space-y-3">
        {tips.map((t) => <li key={t.id}><p>{t.title}</p><p className="mt-0.5 text-sm text-dim">{t.body}</p></li>)}
      </ul>
    </section>
  )
}

function Day({ title, note, disabled, onClick }: { title: string; note?: string; disabled: boolean; onClick: () => void }) {
  return (
    <li><button type="button" disabled={disabled} onClick={onClick} className="flex min-h-13 w-full items-center justify-between gap-3 text-left active:brightness-125">
      <span>{title}</span>{note && <span className="text-sm text-dim">{note}</span>}
    </button></li>
  )
}
