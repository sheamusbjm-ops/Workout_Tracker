import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { BackupPrompt } from '../components/DataSection'
import { InstallHint } from '../components/InstallHint'
import { ActionButton, ActionLink, Check, CoachTips, PinnedAction, ResultText, Row, Rows, Screen, Section } from '../components/kit'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { useToday } from '../components/useToday'
import { db } from '../db/db'
import { MUSCLE_LABELS, type Muscle } from '../db/muscles'
import { startWorkout } from '../db/session'
import { useSettings } from '../db/settings'
import { sessionPreview } from '../db/train'
import { fmtDuration, plural } from '../format'
import { fmtRange } from '../logic/fmtResult'
import { QUOTES, quoteIndexForDay } from '../logic/quotes'
import { todayIndex } from '../logic/week'
import { useMuscleStats } from './Muscles'
import { planRowTitle, useHomeTips, useReviewReady, useTrainHome } from './Train'

function AppHeader() {
  const { showGym } = useSettings()
  return (
    <header className="flex min-h-14 items-center justify-between pt-3">
      <span className="font-title text-2xl font-bold tracking-tight">SHEA</span>
      {showGym && (
        <a href="#/gym" className="-mr-1 flex min-h-11 items-center gap-2 rounded-full px-1 active:bg-raised">
          <PlayerAvatar size={28} alt="" />
          My Gym
        </a>
      )}
    </header>
  )
}

const fmtToday = (day: string) => new Date(`${day}T12:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

/** The other Train layout: every exercise of the next workout with last time's numbers. */
export function TrainList() {
  const today = useToday()
  const home = useTrainHome(today)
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

type Home = NonNullable<ReturnType<typeof useTrainHome>>

function Ready({ home, today }: { home: Home; today: string }) {
  const { profile, days, counts, next, last, week, streak } = home
  const { showCoach } = useSettings()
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

      {showCoach && profile.interview_done_at === null && (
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
        last={last && `${last.title}, ${last.ago}`} />
      <Section title={showCoach ? 'Recovery and coach' : 'Recovery'}>
        <Rows><RecoveryRow />{showCoach && home.plan && <Row href="#/coach/plan" chevron title={planRowTitle(home.plan, home.now)} note="Your plan, and why each weight changes" />}{showCoach && <CoachRow profileId={profile.id} />}</Rows>
      </Section>
      {showCoach && <Tips profileId={profile.id} />}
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

function RecoveryRow() {
  const stats = useMuscleStats()
  const sore = stats ? [...stats.values()].filter((s) => s.recovery < 90).sort((a, b) => a.recovery - b.recovery).slice(0, 3) : []
  return <Row href="#/progress" chevron title="Muscles" note={!stats ? '\u00a0'
    : sore.length ? sore.map((s) => `${MUSCLE_LABELS[s.muscle as Muscle]} ${s.recovery}%`).join(' · ') : 'Every muscle is fresh'} />
}

function CoachRow({ profileId }: { profileId: number }) {
  return useReviewReady(profileId)
    ? <Row href="#/coach/week" chevron title="Your weekly review is ready" note="What went well and what to change" />
    : <Row href="#/coach" chevron title="Talk to SHEA" note="Ask about your training" />
}

function Tips({ profileId }: { profileId: number }) {
  const tips = useHomeTips(profileId)
  return tips ? <CoachTips tips={tips} /> : null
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
