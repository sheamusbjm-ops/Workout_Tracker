import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { getActiveProfile } from '../db/profile'
import { activeWorkout, startWorkout } from '../db/session'
import { nextSplitDay } from '../logic/nextSession'
import { Page } from '../components/Page'
import { Button } from '../components/ui'
import { BackupPrompt } from '../components/DataSection'
import { InstallHint } from '../components/InstallHint'
import { fmtDuration } from '../format'

const TITLE = <span className="font-serif text-4xl font-semibold tracking-tight">Shea&rsquo;s Log</span>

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
    const lifters = await db.profiles.count()
    return { profile, active, days, counts, next: nextSplitDay(days, last?.split_day_id), now: Date.now(), lifters }
  }, [])

  if (!data) return <Page title={TITLE}><p className="text-zinc-400">Loading…</p></Page>
  const { profile, active, days, counts, next, now, lifters } = data

  async function start(dayId: number | null) {
    const id = await startWorkout(profile.id, dayId)
    window.location.hash = `#/workout/${id}`
  }

  const who = (
    <a href="#/profiles" className="rounded-xl bg-zinc-900 px-3 py-2 text-sm">{profile.name} ▾</a>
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
      <InstallHint />
      <BackupPrompt />
      {next ? (
        <button type="button" onClick={() => start(next.id)}
          className="w-full rounded-2xl bg-zinc-100 px-6 py-6 text-left text-zinc-950 active:bg-zinc-300">
          <span className="block text-sm font-medium uppercase tracking-wide">Tap to start</span>
          <span className="block text-3xl font-bold">Next: {next.label}</span>
          <span className="block text-sm">{counts[days.indexOf(next)]} exercises, pre-filled from last time</span>
        </button>
      ) : (
        <p className="rounded-xl bg-zinc-900 p-4">Your split has no days yet. <a className="text-amber-200" href="#/splits">Set one up</a>.</p>
      )}

      <Button className="mt-4 w-full" onClick={() => setShowAll(!showAll)}>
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
      {lifters > 1 && (
        <a href="#/together" className="mt-3 flex min-h-12 items-center justify-center rounded-xl bg-zinc-900 text-zinc-200">
          Train together: compare last numbers
        </a>
      )}
      <a href="#/splits" className="mt-3 flex min-h-12 items-center justify-center rounded-xl text-zinc-300">
        Edit split and days
      </a>
    </Page>
  )
}

