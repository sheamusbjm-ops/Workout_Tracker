import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { BackupPrompt } from '../components/DataSection'
import { InstallHint } from '../components/InstallHint'
import { ActionButton, ActionLink, AppHeader, Check, CoachTips, PinnedAction, ResultText, Row, Rows, Screen, Section } from '../components/kit'
import { useToday } from '../components/useToday'
import { weekOpened } from '../db/coach'
import { db } from '../db/db'
import { MUSCLE_LABELS, type Muscle } from '../db/muscles'
import { getActiveProfile } from '../db/profile'
import { recentReviews } from '../db/review'
import { activeWorkout, startWorkout } from '../db/session'
import { sessionPreview } from '../db/train'
import { fmtDuration, plural } from '../format'
import { coachTips } from '../logic/coach'
import { addWeeks, lastFullWeek } from '../logic/coachData'
import { fmtRange } from '../logic/fmtResult'
import { nextSplitDay } from '../logic/nextSession'
import { QUOTES, quoteIndexForDay } from '../logic/quotes'
import { daysAgoLabel, startOfWeek, todayIndex, trainedDays, weekStreak } from '../logic/week'
import { useMuscleStats } from './Muscles'

const fmtToday = (day: string) => new Date(`${day}T12:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

export function Train() {
  const today = useToday()
  const home = useLiveQuery(async () => {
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
    return {
      profile, active, days, counts, lastAny, next: nextSplitDay(days, lastOfSplit?.split_day_id),
      week: trainedDays(starts.filter((t) => t >= startOfWeek(now)), now), streak: weekStreak(starts, now),
    }
  }, [today])

  if (!home) return <Screen><AppHeader /></Screen>
  if (home.active) return <InProgress id={home.active.id} title={home.active.title} startedAt={home.active.started_at} today={today} />
  return <Ready key={`${home.next?.id}`} home={home} today={today} />
}

/** An unfinished session always comes first. */
function InProgress({ id, title, startedAt, today }: { id: number; title: string; startedAt: number; today: string }) {
  const [now] = useState(() => Date.now())
  const items = useLiveQuery(async () => {
    const wes = await db.workout_exercises.where('workout_id').equals(id).sortBy('position')
    const exercises = await db.exercises.bulkGet(wes.map((w) => w.exercise_id))
    return Promise.all(wes.map(async (we, i) => {
      const sets = await db.sets.where('workout_exercise_id').equals(we.id).toArray()
      return { id: we.id, name: exercises[i]?.name ?? 'Unknown exercise', saved: sets.filter((s) => s.completed).length, total: sets.length }
    }))
  }, [id])
  const saved = items?.reduce((n, i) => n + i.saved, 0) ?? 0
  const total = items?.reduce((n, i) => n + i.total, 0) ?? 0
  return (
    <Screen dock="pinned">
      <AppHeader />
      <p className="mt-6 text-dim">{fmtToday(today)}</p>
      <h1 className="mt-1 text-[1.75rem] font-semibold leading-tight">{title}</h1>
      <p className="mt-1.5 text-dim">In progress · {now - startedAt < 60_000 ? 'just started' : `started ${fmtDuration(now - startedAt)} ago`}{items && ` · ${saved} of ${plural(total, 'set')} saved`}</p>
      {items && items.length > 0 && (
        <Section title="Exercises" aside="Saved sets">
          <Rows>
            {items.map((i) => (
              <Row key={i.id} title={i.name} value={
                <span className="flex items-center gap-2">
                  {i.total > 0 && i.saved === i.total && <Check />}{i.saved} of {i.total}
                </span>} />
            ))}
          </Rows>
        </Section>
      )}
      <PinnedAction><ActionLink href={`#/workout/${id}`}>Resume workout</ActionLink></PinnedAction>
    </Screen>
  )
}

type Home = {
  profile: NonNullable<Awaited<ReturnType<typeof getActiveProfile>>>
  days: { id: number; label: string }[]
  counts: number[]
  next: { id: number; label: string } | null | undefined
  lastAny: { title: string; started_at: number } | undefined
  week: boolean[]
  streak: number
}

function Ready({ home, today }: { home: Home; today: string }) {
  const { profile, days, counts, next, lastAny, week, streak } = home
  const [picked, setPicked] = useState<number | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [starting, setStarting] = useState(false)
  const day = days.find((d) => d.id === picked) ?? next
  const preview = useLiveQuery(async () => (day ? { dayId: day.id, ...await sessionPreview(profile.id, day.id, profile.unit, Date.now()) } : null), [profile.id, profile.unit, day?.id])
  // While another day loads, the old one's exercises must not sit under the new name.
  const shown = preview?.dayId === day?.id ? preview : undefined

  async function start(dayId: number | null) {
    if (starting) return // a double tap must not open two workouts
    setStarting(true)
    try { window.location.hash = `#/workout/${await startWorkout(profile.id, dayId)}` } catch (e) { setStarting(false); throw e }
  }

  const details = shown && [
    plural(shown.rows.length, 'exercise'), plural(shown.sets, 'set'), shown.lastMinutes !== null && `${fmtDuration(shown.lastMinutes * 60_000)} last time`,
  ].filter(Boolean).join(' · ')

  return (
    <Screen dock="pinned">
      <AppHeader />
      <p className="mt-6 text-dim">{fmtToday(today)}</p>
      {day ? <>
        <h1 className="mt-1 text-[1.75rem] font-semibold leading-tight">{day.label}</h1>
        <p className="mt-1.5 min-h-6 text-dim">{details}</p>
        <Recovering muscles={shown?.rows.map((r) => r.exercise.primary_muscle)} />
      </> : <>
        <h1 className="mt-1 text-[1.75rem] font-semibold leading-tight">No routine yet</h1>
        <p className="mt-1.5 text-dim">Your split has no days. <a className="underline underline-offset-4" href="#/splits">Set one up</a>, or start an empty workout.</p>
      </>}

      {profile.interview_done_at === null && (
        <div className="mt-6"><Rows><Row href="#/interview" title="Finish your interview with SHEA" note="A few more answers and I can coach you properly." chevron /></Rows></div>
      )}

      {day && (
        <Section title="Exercises" aside="Previous heaviest set">
          <Rows>
            {shown?.rows.map((r, i) => (
              <Row key={i} title={r.exercise.name}
                note={`${plural(r.sets, 'set')}${r.exercise.cardio ? '' : ` · ${fmtRange(r.repMin, r.repMax)} reps`}`}
                value={<ResultText result={r.previous} assisted={r.exercise.is_assisted} />} />
            ))}
          </Rows>
          {shown && shown.rows.length === 0 && <p className="py-3 text-dim">This day has no exercises yet. <a className="underline underline-offset-4" href={`#/day/${day.id}`}>Add some</a>.</p>}
        </Section>
      )}

      <div className="mt-5">
        <Rows>
          <Row title={choosing ? 'Hide other days' : 'Do a different day'} onClick={() => setChoosing(!choosing)} />
          {choosing && days.map((d, i) => (
            <Row key={d.id} title={d.label} note={plural(counts[i], 'exercise')} value={d.id === day?.id ? <Check /> : undefined}
              onClick={() => { setPicked(d.id); setChoosing(false); window.scrollTo(0, 0) }} />
          ))}
          {choosing && day && <Row title="Empty workout" note="Starts right away" onClick={() => start(null)} />}
          <Row href="#/splits" title="Edit split and days" chevron />
        </Rows>
      </div>

      <Week week={week} goal={profile.training_days ?? (days.length || null)} streak={streak}
        last={lastAny ? `${lastAny.title}, ${daysAgoLabel(lastAny.started_at, Date.now())}` : null} />
      <SheaRows profileId={profile.id} />
      <Tips profileId={profile.id} />
      <div className="mt-9 empty:hidden"><BackupPrompt /><InstallHint /></div>
      <Quote />

      <PinnedAction>
        <ActionButton disabled={starting} onClick={() => start(day?.id ?? null)}>{day ? 'Start workout' : 'Start empty workout'}</ActionButton>
      </PinnedAction>
    </Screen>
  )
}

/** One line, only when something this day trains is still tired. */
function Recovering({ muscles }: { muscles: string[] | undefined }) {
  const stats = useMuscleStats()
  const tired = [...new Set(muscles?.filter(Boolean))].map((m) => stats?.get(m)).filter((s) => s !== undefined && s.recovery < 70)
  if (tired.length === 0) return null
  return <p className="mt-1 text-dim">Still recovering: {tired.map((s) => `${MUSCLE_LABELS[s!.muscle as Muscle]} ${s!.recovery}%`).join(', ')}</p>
}

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function Week({ week, goal, last, streak }: { week: boolean[]; goal: number | null; last: string | null; streak: number }) {
  const done = week.filter(Boolean).length
  const now = todayIndex(Date.now())
  return (
    <Section title="This week" aside={goal ? `${done} of ${goal} days` : plural(done, 'day')}>
      <ol className="grid grid-cols-7 border-y border-line py-3 text-center text-sm">
        {week.map((trained, i) => (
          <li key={i} aria-label={`${DAY_NAMES[i]}, ${trained ? 'trained' : i > now ? 'to come' : 'no workout'}`} className="flex flex-col items-center gap-1">
            <span aria-hidden className={i === now ? '' : 'text-dim'}>{DAY_LETTERS[i]}</span>
            <span aria-hidden className="flex h-6 w-6 items-center justify-center">
              {trained ? <Check /> : <span className={`h-1.5 w-1.5 rounded-full ${i === now ? 'bg-soft' : 'bg-line'}`} />}
            </span>
          </li>
        ))}
      </ol>
      {last && <p className="pt-3 text-sm text-dim">Last workout: {last}{streak > 1 && `. Trained ${streak} weeks in a row`}.</p>}
    </Section>
  )
}

/** Ways in to recovery and the coach. */
function SheaRows({ profileId }: { profileId: number }) {
  const stats = useMuscleStats()
  const [now] = useState(() => Date.now())
  const fresh = useLiveQuery(async () => {
    const week = lastFullWeek(now)
    const trained = await db.workouts.where('[profile_id+started_at]')
      .between([profileId, week], [profileId, addWeeks(week, 1)], true, false).filter((w) => w.ended_at !== null).count()
    return trained > 0 && !(await weekOpened(profileId, week))
  }, [profileId, now])
  const all = stats ? [...stats.values()] : []
  const sore = all.filter((s) => s.recovery < 90).sort((a, b) => a.recovery - b.recovery).slice(0, 3)
  return (
    <Section title="Recovery and coach">
      <Rows>
        <Row href="#/progress" chevron title="Recovery" note={!stats ? '\u00a0'
          : sore.length ? sore.map((s) => `${MUSCLE_LABELS[s.muscle as Muscle]} ${s.recovery}%`).join(' · ') : 'Every muscle is fresh'} />
        <Row href={fresh ? '#/coach/week' : '#/coach'} chevron title={fresh ? 'Your weekly summary is ready' : 'Talk to SHEA'}
          note={fresh ? 'What went well and what to change' : 'Ask about your training'} />
      </Rows>
    </Section>
  )
}

function Tips({ profileId }: { profileId: number }) {
  const [now] = useState(() => Date.now())
  const tips = useLiveQuery(async () => {
    const reviews = await recentReviews(profileId, 10)
    const ids = [...new Set(reviews.flatMap((r) => Object.keys(r.lift_feel ?? {}).map(Number)))]
    const named = (await db.exercises.bulkGet(ids)).filter((e) => e !== undefined)
    return coachTips({ reviews, exerciseNames: new Map(named.map((e) => [e.id, e.name])), now }).filter((t) => t.tone !== 'good')
  }, [profileId, now])
  return tips ? <CoachTips tips={tips} limit={2} /> : null
}

function Quote() {
  const [i, setI] = useState(() => quoteIndexForDay(Date.now()))
  const q = QUOTES[i]
  return (
    <button type="button" onClick={() => setI((i + 1) % QUOTES.length)} aria-label="Next quote" className="mt-9 block min-h-11 w-full text-left text-dim">
      “{q.text}”{q.by !== 'Unknown' && <span className="mt-1 block text-sm">{q.by}</span>}
    </button>
  )
}
