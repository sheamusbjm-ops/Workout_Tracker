import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { ChangeCard } from '../components/ChangeCard'
import { CoachAvatar } from '../components/CoachAvatar'
import { Page } from '../components/Page'
import { BackLink } from '../components/ui'
import { getChanges, markWeekOpened, syncWeekProposals } from '../db/coach'
import { loadSnapshot } from '../db/coachData'
import { fmtDuration } from '../format'
import { proposeChanges } from '../logic/coachChanges'
import { addWeeks, lastFullWeek } from '../logic/coachData'
import { weekSummary, type WeekPoint } from '../logic/coachWeek'
import { weekStart } from '../logic/volume'

const day = (ts: number) => new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

export function CoachWeek({ week: asked }: { week: number | null }) {
  const [now] = useState(() => Date.now())
  const latest = lastFullWeek(now)
  const week = asked === null ? latest : Math.min(weekStart(asked), weekStart(now))
  const data = useLiveQuery(async () => {
    const loaded = await loadSnapshot(now)
    return loaded && { ...loaded, changes: await getChanges(loaded.profileId) }
  }, [now])
  const summary = useMemo(() => (data ? weekSummary(data.snapshot, week) : null), [data, week])

  // Suggestions are made for the last full week only, from the routine as it is today.
  const profileId = data?.profileId
  const proposals = useMemo(() => (data && week === latest
    ? proposeChanges(data.snapshot, week, data.changes.filter((c) => c.week_start !== week)) : null), [data, week, latest])
  useEffect(() => {
    if (profileId === undefined || proposals === null) return
    void markWeekOpened(profileId, week)
    void syncWeekProposals(profileId, week, proposals)
  }, [profileId, proposals, week])

  const back = <BackLink href="#/coach">Coach</BackLink>
  if (!data || !summary) return <Page title="Weekly summary" back={back}><p className="text-zinc-400">{data === null ? 'No profile yet.' : 'Loading…'}</p></Page>

  const changes = data.changes.filter((c) => c.week_start === week && (week === latest || c.status !== 'proposed'))
  const first = data.snapshot.workouts[0]?.date
  const hasOlder = first !== undefined && week > weekStart(first)
  const { stats } = summary

  return (
    <Page title="Weekly summary" back={back}>
      <nav aria-label="Weeks" className="-mt-2 mb-3 flex items-center justify-between text-sm">
        {hasOlder ? <a href={`#/coach/week/${addWeeks(week, -1)}`} aria-label="Week before" className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-xl">‹</a> : <span className="w-11" />}
        <span className="text-zinc-300">{day(week)} – {day(addWeeks(week, 1) - 1)}{summary.partial ? ', so far' : ''}</span>
        {week < weekStart(now) ? <a href={`#/coach/week/${addWeeks(week, 1)}`} aria-label="Week after" className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-xl">›</a> : <span className="w-11" />}
      </nav>

      <section className="rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-800 via-zinc-900 to-zinc-950 p-5">
        <div className="flex items-center gap-4">
          <CoachAvatar size={56} />
          <h2 className="text-2xl font-bold leading-tight tracking-tight">{summary.headline}</h2>
        </div>
        {stats.workouts > 0 && (
          <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
            <Stat value={String(stats.workouts)} label={stats.workouts === 1 ? 'workout' : 'workouts'} />
            <Stat value={String(stats.sets)} label="hard sets" />
            <Stat value={fmtDuration(stats.minutes * 60_000)} label="training" />
          </dl>
        )}
      </section>

      {stats.workouts === 0 && (
        <p className="mt-4 text-zinc-300">
          {summary.partial ? 'Log a workout and this fills in as you go.' : 'Weeks off happen. Your rotation picks up exactly where you left it.'}
        </p>
      )}

      {summary.sections.map((s) => (
        <section key={s.id} className="mt-5">
          <h2 className="text-sm font-medium text-zinc-400">{s.title}</h2>
          <ul className="mt-2 space-y-2">{s.points.map((p) => <Point key={p.text} point={p} />)}</ul>
        </section>
      ))}

      {summary.unseen.length > 0 && stats.workouts > 0 && (
        <details className="mt-5 rounded-2xl bg-zinc-900 px-4 py-3">
          <summary className="cursor-pointer text-sm text-zinc-300">What I couldn't see ({summary.unseen.length})</summary>
          <ul className="mt-2 space-y-2 text-sm text-zinc-400">{summary.unseen.map((u) => <li key={u}>{u}</li>)}</ul>
        </details>
      )}

      {!summary.partial && (stats.workouts > 0 || changes.length > 0 || (week === latest && summary.focus.length > 0)) && (
        <section className="mt-7">
          <h2 className="text-xl font-bold">{week === latest ? 'For this week' : 'What you changed'}</h2>
          {week === latest && summary.focus.length > 0 && (
            <ul className="mt-2 space-y-2">{summary.focus.map((f) => <Point key={f} point={{ tone: 'info', text: f }} />)}</ul>
          )}
          {week === latest && changes.length > 0 && <p className="mt-1 text-sm text-zinc-400">Your routine only changes if you say so.</p>}
          <div className="mt-3 space-y-3">{changes.map((c) => <ChangeCard key={c.id} change={c} now={now} />)}</div>
          {changes.length === 0 && stats.workouts > 0 && (
            <p className="mt-2 text-zinc-300">{week === latest ? 'No routine changes. What you have is working, or needs another week before I can tell.' : 'No routine changes from this week.'}</p>
          )}
        </section>
      )}
    </Page>
  )
}

const TONES: Record<WeekPoint['tone'], { dot: string; label: string }> = {
  good: { dot: 'bg-zinc-100', label: 'Going well: ' }, 'heads-up': { dot: 'bg-amber-400', label: 'Watch: ' }, info: { dot: 'bg-zinc-600', label: '' },
}
function Point({ point }: { point: WeekPoint }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden className={`mt-2 h-2 w-2 shrink-0 rounded-full ${TONES[point.tone].dot}`} />
      <span className="text-zinc-200"><span className="sr-only">{TONES[point.tone].label}</span>{point.text}</span>
    </li>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-zinc-950/50 px-2 py-3">
      <dd className="text-xl font-semibold tabular-nums">{value}</dd>
      <dt className="text-xs text-zinc-400">{label}</dt>
    </div>
  )
}
