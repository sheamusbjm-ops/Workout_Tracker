import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { loadGym, syncGym } from '../db/gym'
import { useActiveProfile } from '../db/profile'
import type { BadgeId } from '../logic/badges'
import type { Award } from '../logic/stations'
import { useToday } from './useToday'

export interface GymNews { coins: number; workouts: number; unlocked: string[]; badges: BadgeId[]; medals: Award[] }

/** The gym's state. Opening it collects coins for workouts finished since last time. */
export function useGym() {
  const profileId = useActiveProfile()?.id
  const today = useToday()
  const [collected, setCollected] = useState(false)
  const [news, setNews] = useState<GymNews | null>(null)
  useEffect(() => {
    if (profileId === undefined) return
    let gone = false
    void syncGym(profileId).then((n) => {
      if (gone) return
      if (n.coins > 0 || n.unlocked.length > 0 || n.badges.length > 0 || n.medals.length > 0) setNews(n)
    }).finally(() => { if (!gone) setCollected(true) })
    return () => { gone = true }
  }, [profileId, today]) // a medal can be due after midnight without training
  const gym = useLiveQuery(async () => (profileId === undefined || !collected ? undefined : loadGym(profileId)), [profileId, collected, today])
  return { profileId, gym, news, today }
}
