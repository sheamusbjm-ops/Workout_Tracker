import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { adjustRest, formatClock, remainingSeconds, startRest, type RestTimerState } from '../logic/restTimer'

const KEY = 'rest-timer'
let audio: AudioContext | null = null

/** Must be called from a tap so iOS lets us play the end-of-rest beep later. */
function unlockAudio() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
  } catch { /* no audio available */ }
}

function alertRestOver(sound: boolean) {
  navigator.vibrate?.([250, 120, 250])
  if (!sound || !audio) return
  const t = audio.currentTime
  for (const offset of [0, 0.25, 0.5]) {
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.3, t + offset)
    gain.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.2)
    osc.connect(gain).connect(audio.destination)
    osc.start(t + offset)
    osc.stop(t + offset + 0.2)
  }
}

interface RestTimerApi {
  state: RestTimerState | null
  start: (seconds: number) => void
  adjust: (deltaSeconds: number) => void
  stop: () => void
}
const Ctx = createContext<RestTimerApi | null>(null)

function load(): RestTimerState | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as RestTimerState | null
    return s && s.endsAt > Date.now() ? s : null
  } catch { return null }
}

export function RestTimerProvider({ sound, children }: { sound: boolean; children: ReactNode }) {
  const [state, setState] = useState<RestTimerState | null>(load)
  const save = useCallback((s: RestTimerState | null) => {
    setState(s)
    if (s) localStorage.setItem(KEY, JSON.stringify(s))
    else localStorage.removeItem(KEY)
  }, [])

  useEffect(() => {
    if (!state) return
    const ms = state.endsAt - Date.now()
    const id = window.setTimeout(() => { alertRestOver(sound); save(null) }, Math.max(0, ms))
    return () => window.clearTimeout(id)
  }, [state, sound, save])

  const api = useMemo<RestTimerApi>(() => ({
    state,
    start: (seconds) => { unlockAudio(); save(startRest(Date.now(), seconds)) },
    adjust: (d) => state && save(adjustRest(state, Date.now(), d)),
    stop: () => save(null),
  }), [state, save])

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}

export function useRestTimer(): RestTimerApi {
  const api = useContext(Ctx)
  if (!api) throw new Error('RestTimerProvider missing')
  return api
}

/** Floating countdown shown above the bottom nav while resting. */
export function RestBar() {
  const { state, adjust, stop } = useRestTimer()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!state) return
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [state])
  if (!state) return null
  const left = remainingSeconds(state, now)
  const pct = Math.min(100, (left / state.total) * 100)
  return (
    <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 px-3 pb-2">
      <div className="mx-auto max-w-xl overflow-hidden rounded-2xl bg-slate-700 shadow-lg">
        <div className="h-1 bg-green-500 transition-[width]" style={{ width: `${pct}%` }} />
        <div className="flex items-center gap-2 p-2">
          <span className="text-sm text-slate-300">Rest</span>
          <span className="flex-1 text-2xl font-bold tabular-nums" role="timer">{formatClock(left)}</span>
          <button type="button" className="h-11 rounded-lg bg-slate-600 px-3" onClick={() => adjust(-15)}>−15</button>
          <button type="button" className="h-11 rounded-lg bg-slate-600 px-3" onClick={() => adjust(15)}>+15</button>
          <button type="button" className="h-11 rounded-lg bg-slate-900 px-3" onClick={stop}>Skip</button>
        </div>
      </div>
    </div>
  )
}
