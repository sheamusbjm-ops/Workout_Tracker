import { useEffect, useState } from 'react'

const pathOf = (hash: string) => hash.replace(/^#/, '') || '/'
let previous: string | null = null

/** The screen shown before this one, or null right after the app opens. */
export const cameFrom = () => previous

/** Minimal hash router: works on any static host with no rewrite rules. */
export function useHashRoute(): string {
  const read = () => pathOf(window.location.hash)
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const onChange = (e: HashChangeEvent) => { previous = pathOf(new URL(e.oldURL).hash); setRoute(read()) }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}
