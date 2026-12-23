import { useEffect, useState } from 'react'
import { dayKey } from '../logic/day'

/** Today's day key; moves on when the app is reopened after midnight. */
export function useToday(): string {
  const [today, setToday] = useState(() => dayKey(Date.now()))
  useEffect(() => {
    const check = () => setToday(dayKey(Date.now()))
    document.addEventListener('visibilitychange', check)
    const timer = setInterval(check, 60_000)
    return () => { document.removeEventListener('visibilitychange', check); clearInterval(timer) }
  }, [])
  return today
}
