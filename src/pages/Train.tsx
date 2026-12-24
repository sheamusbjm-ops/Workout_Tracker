import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { BodyFigure } from '../components/BodyMap'
import { CoachAvatar } from '../components/CoachAvatar'
import { BackupPrompt } from '../components/DataSection'
import { InstallHint } from '../components/InstallHint'
import { cardClass, Eyebrow } from '../components/kit'
import { Logo } from '../components/Logo'
import { Page } from '../components/Page'
import { StartBar } from '../components/StartBar'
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
import { sessionPreview, type SessionPreview } from '../db/train'
import type { Workout } from '../db/types'
import { fmtDuration, plural } from '../format'
import { coachTips } from '../logic/coach'
import { addWeeks, lastFullWeek, type CoachPlan } from '../logic/coachData'
import { readyLine, weekLine } from '../logic/home'
import { nextSplitDay } from '../logic/nextSession'
import { titleSize } from '../logic/startBar'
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

  if (!home) return <Page title={<Logo />}>{null}</Page>
  const { profile, active, days, counts, next, preview, now, plan, streak, week, last } = home

  /** Opens another day from the list; the bar has its own guard. */
  async function start(dayId: number | null) {
    if (starting) return // a double tap must not open two workouts
    setStarting(true)
    try { window.location.hash = await create(dayId) } catch (e) { setStarting(false); throw e }
  }
  const create = async (dayId: number | null) => `#/workout/${await startWorkout(profile.id, dayId)}`

  return (
    <Page title={<Logo />} action={<Links gym={showGym} name={profile.name === DEFAULT_NAME ? 'Profile' : profile.name} />}>
      <Quote />
      {active ? <InProgress workout={active} now={now} />
        : next && preview ? <Next label={next.label} dayId={next.id} preview={preview} filled={plan ? 'set by your plan' : preview.rows.some((r) => r.previous) ? 'pre-filled from last time' : null} onStart={() => create(next.id)} />
          : (
            <section>
              <Eyebrow>Up next</Eyebrow>
              <DayTitle>No routine yet</DayTitle>
              <p className="text-dim">Your split has no days. <a className="text-soft underline underline-offset-4" href="#/splits">Set one up</a>, or start an empty workout.</p>
              <Bar><StartBar plates={[]} label="Start empty workout" hint="Slide to start" onLoaded={() => create(null)} /></Bar>
            </section>
          )}
      {showCoach && !active && profile.interview_done_at === null && (
        <CoachRow href="#/interview" title="Finish your interview with SHEA" note="A few more answers and I can coach you properly." />
      )}

      <Week week={week} streak={streak} goal={profile.training_days ?? (days.length || null)} last={last} />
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

const DayTitle = ({ children }: { children: string }) => (
  <h2 className="-ml-0.5 mt-1.5 mb-2 break-words font-title font-bold leading-[0.95] tracking-tighter" style={{ fontSize: titleSize(children) }}>{children}</h2>
)
/** The bar runs off both edges of the page. */
const Bar = ({ children }: { children: ReactNode }) => <div className="-mx-4 mt-2">{children}</div>

interface Lift { name: string; note: string; done: boolean }

function Lifts({ lifts }: { lifts: Lift[] }) {
  if (lifts.length === 0) return null
  return (
    <ul aria-label="Exercises" className="mt-2 divide-y divide-line border-y border-line">
      {lifts.map((l, i) => (
        <li key={i} className={`flex items-baseline justify-between gap-3 py-2.5 ${l.done ? 'text-dim' : ''}`}>
          <span className="min-w-0 break-words">{l.name}</span>
          <span className="shrink-0 text-sm text-dim tabular-nums">{l.note}</span>
        </li>
      ))}
    </ul>
  )
}

/** An unfinished workout always comes first. Finished exercises are the red plates. */
function InProgress({ workout, now }: { workout: Workout; now: number }) {
  const lifts = useLiveQuery(async () => {
    const wes = await db.workout_exercises.where('workout_id').equals(workout.id).sortBy('position')
    const exercises = await db.exercises.bulkGet(wes.map((w) => w.exercise_id))
    return Promise.all(wes.map(async (we, i) => {
      const sets = await db.sets.where('workout_exercise_id').equals(we.id).toArray()
      return { name: exercises[i]?.name ?? 'Unknown exercise', saved: sets.filter((s) => s.completed).length, sets: sets.length }
    }))
  }, [workout.id])
  const age = now - workout.started_at
  const isDone = (l: { saved: number; sets: number }) => l.sets > 0 && l.saved === l.sets
  const sum = (key: 'saved' | 'sets') => lifts?.reduce((n, l) => n + l[key], 0) ?? 0
  return (
    <section>
      <Eyebrow>Workout in progress</Eyebrow>
      <DayTitle>{workout.title}</DayTitle>
      <p className="min-h-5 text-sm text-dim">{age < 60_000 ? 'Just started' : `Started ${fmtDuration(age)} ago`}{lifts && ` · ${sum('saved')} of ${plural(sum('sets'), 'set')} saved`}</p>
      <Bar><StartBar plates={(lifts ?? []).map((l) => ({ sets: l.sets, done: isDone(l) }))} label="Resume workout" hint="Slide to resume" onLoaded={async () => `#/workout/${workout.id}`} /></Bar>
      <Lifts lifts={(lifts ?? []).map((l) => ({ name: l.name, note: isDone(l) ? 'Done' : `${l.saved} of ${plural(l.sets, 'set')}`, done: isDone(l) }))} />
    </section>
  )
}

function Next({ label, dayId, preview, filled, onStart }: { label: string; dayId: number; preview: SessionPreview; filled: string | null; onStart: () => Promise<string> }) {
  const stats = useMuscleStats()
  const { rows, sets } = preview
  const muscles = [...new Set(rows.map((r) => r.exercise.primary_muscle).filter(Boolean))]
    .flatMap((m) => { const s = stats?.get(m); return s ? [{ name: MUSCLE_LABELS[m as Muscle], recovery: s.recovery }] : [] })
  return (
    <section>
      <Eyebrow>Up next</Eyebrow>
      <DayTitle>{label}</DayTitle>
      {rows.length === 0
        ? <p className="text-dim">This day has no exercises yet. <a className="text-soft underline underline-offset-4" href={`#/day/${dayId}`}>Add some</a>.</p>
        : <p className="text-sm text-dim">{plural(rows.length, 'exercise')} · {plural(sets, 'set')}{filled && ` · ${filled}`}</p>}
      <Bar><StartBar plates={rows.map((r) => ({ sets: r.sets, done: false }))} label="Start workout" hint="Slide to start" onLoaded={onStart} /></Bar>
      <p className="mt-1 min-h-5 text-sm text-dim">{readyLine(muscles)}</p>
      <Lifts lifts={rows.map((r) => ({ name: r.exercise.name, note: plural(r.sets, 'set'), done: false }))} />
    </section>
  )
}

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function Week({ week, streak, goal, last }: { week: boolean[]; streak: number; goal: number | null; last: { title: string; ago: string } | null }) {
  const now = todayIndex(Date.now())
  return (
    <section aria-label="This week" className="mt-7 mb-6">
      <h2 className="text-lg font-semibold">{streak > 0 ? `${plural(streak, 'week')} in a row` : 'This week'}</h2>
      <p className="mt-0.5 text-sm text-dim">{weekLine(week.filter(Boolean).length, goal, last)}</p>
      <ol className="week-bar -mx-4 mt-3.5 grid grid-cols-7 text-center text-xs text-dim">
        {week.map((trained, i) => (
          <li key={i} aria-label={`${DAY_NAMES[i]}, ${trained ? 'trained' : i > now ? 'to come' : 'no workout'}`} className="flex flex-col items-center gap-1.5">
            <i aria-hidden className={`${trained ? 'hit' : ''} ${i === now ? 'today' : ''}`} />
            <span aria-hidden className={i === now ? 'font-bold text-soft' : ''}>{DAY_LETTERS[i]}</span>
          </li>
        ))}
      </ol>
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
