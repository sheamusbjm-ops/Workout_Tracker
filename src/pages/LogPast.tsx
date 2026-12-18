import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { getActiveProfile } from '../db/profile'
import { startWorkout } from '../db/session'
import { Page } from '../components/Page'
import { BackLink, Button, Label, TextInput } from '../components/ui'
import { toLocalInput } from '../format'

/** "I forgot to log it": pick a date and a split day, then fill in the sets. */
export function LogPast() {
  const [now] = useState(() => Date.now())
  const [when, setWhen] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() - 1); d.setHours(18, 0, 0, 0)
    return toLocalInput(d.getTime())
  })
  const data = useLiveQuery(async () => {
    const profile = await getActiveProfile()
    const days = profile?.split_id ? await db.split_days.where('split_id').equals(profile.split_id).sortBy('position') : []
    return { profile, days }
  }, [])
  const startedAt = new Date(when).getTime()
  const valid = Number.isFinite(startedAt) && startedAt < now

  async function start(dayId: number | null) {
    if (!data?.profile || !valid) return
    const id = await startWorkout(data.profile.id, dayId, { startedAt })
    window.location.hash = `#/workout/${id}`
  }

  return (
    <Page title="Log past workout" back={<BackLink href="#/history">History</BackLink>}>
      <label className="block"><Label>When did you train?</Label>
        <TextInput type="datetime-local" value={when} max={toLocalInput(now)} onChange={(e) => setWhen(e.target.value)} />
      </label>
      {!valid && <p className="mt-2 text-amber-400">Pick a time in the past.</p>}
      <h2 className="mt-6 mb-2 text-sm text-slate-400">Which day was it?</h2>
      <ul className="space-y-2">
        {data?.days.map((d) => (
          <li key={d.id}><Button className="w-full text-left" disabled={!valid} onClick={() => start(d.id)}>{d.label}</Button></li>
        ))}
        <li><Button className="w-full text-left" disabled={!valid} onClick={() => start(null)}>Something else (empty)</Button></li>
      </ul>
      <p className="mt-4 text-sm text-slate-400">
        Backfilled workouts count toward your rotation like any other, so “Next session” moves on if this is your latest.
      </p>
    </Page>
  )
}
