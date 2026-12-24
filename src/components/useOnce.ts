import { useCallback, useRef } from 'react'

/** Runs a save once per tap: a second tap on the same thing is ignored while the first is saving and for a moment after. */
export function useOnce(pause = 600) {
  const busy = useRef(new Set<string | number>())
  return useCallback(async (key: string | number, job: () => Promise<unknown>) => {
    if (busy.current.has(key)) return
    busy.current.add(key)
    try { await job() } finally { setTimeout(() => busy.current.delete(key), pause) }
  }, [pause])
}
