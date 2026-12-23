import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { weekOpened } from '../db/coach'
import { getActiveProfile } from '../db/profile'
import { addWeeks, lastFullWeek } from '../logic/coachData'
import { CoachAvatar } from './CoachAvatar'

/** Way in to the coach from the home screen. Says so when last week's summary hasn't been opened. */
export function CoachHome() {
  const [now] = useState(() => Date.now())
  const fresh = useLiveQuery(async () => {
    const profile = await getActiveProfile()
    if (!profile) return false
    const week = lastFullWeek(now)
    const trained = await db.workouts.where('[profile_id+started_at]')
      .between([profile.id, week], [profile.id, addWeeks(week, 1)], true, false).filter((w) => w.ended_at !== null).count()
    return trained > 0 && !(await weekOpened(profile.id, week))
  }, [now])
  if (fresh === undefined) return null
  return (
    <a href={fresh ? '#/coach/week' : '#/coach'} className="mt-3 flex min-h-16 items-center gap-3 rounded-2xl bg-zinc-900 p-3 active:bg-zinc-800">
      <CoachAvatar size={44} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{fresh ? 'Your weekly summary is ready' : 'Talk to SHEA'}</span>
        <span className="block text-sm text-zinc-400">{fresh ? 'What went well and what to change' : 'Ask about your training'}</span>
      </span>
      <span className="text-zinc-500" aria-hidden>›</span>
    </a>
  )
}
