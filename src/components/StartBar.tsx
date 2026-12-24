import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useSettings } from '../db/settings'
import { MAX_PLATES, plateHeight, releaseStarts, type Plate } from '../logic/startBar'
import { playClank, playTick, unlockAudio } from './sound'

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Slide the red plate along the bar to start. A tap, Enter or a screen reader sends it across by itself.
 * Vertical swipes still scroll the page, and the plate rests clear of the edge that iPhones use for "back".
 * onLoaded runs once, just after the plate hits the stack.
 */
export function StartBar({ plates, label, hint, onLoaded }: {
  plates: Plate[]; label: string; hint: string
  /** Does the work and returns the hash to open. */
  onLoaded: () => Promise<string>
}) {
  const { setSound } = useSettings()
  const stack = useRef<HTMLSpanElement>(null)
  const puck = useRef<HTMLSpanElement>(null)
  const say = useRef<HTMLSpanElement>(null)
  const drag = useRef<{ id: number; x: number; from: number; lastX: number; lastT: number; speed: number; moved: boolean } | null>(null)
  const at = useRef(0)
  const frame = useRef(0)
  const busy = useRef(false)
  const swiped = useRef(false)
  const owed = useRef(false)
  const alive = useRef(true)
  const [phase, setPhase] = useState<'idle' | 'held' | 'hit'>('idle')

  useEffect(() => {
    alive.current = true
    return () => { alive.current = false; cancelAnimationFrame(frame.current) }
  }, [])

  const end = () => stack.current!.offsetLeft - puck.current!.offsetLeft - puck.current!.offsetWidth - 1

  function put(x: number) {
    const max = end()
    const next = Math.max(0, Math.min(max, x))
    if (setSound && Math.floor(next / 13) !== Math.floor(at.current / 13)) playTick()
    at.current = next
    puck.current!.style.transform = `translateX(${next}px)`
    say.current!.style.opacity = String(Math.max(0, 1 - (next / max) * 1.9))
  }

  function glide(to: number, ms: number, ease: (k: number) => number, done?: () => void) {
    const from = at.current
    const t0 = performance.now()
    cancelAnimationFrame(frame.current)
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / ms))
      put(from + (to - from) * ease(k))
      if (k < 1) frame.current = requestAnimationFrame(step)
      else done?.()
    }
    frame.current = requestAnimationFrame(step)
  }

  async function open(wait: number) {
    try {
      if (wait) await new Promise((r) => setTimeout(r, wait))
      if (!alive.current) return // left for another tab meanwhile: start nothing
      // Saving a new workout already replaces this bar on the page, so don't check again before opening it.
      window.location.hash = await onLoaded()
    } catch (e) {
      // Put the plate back so the person can try again.
      busy.current = false
      if (alive.current) { setPhase('idle'); put(0) }
      throw e
    }
  }

  function hit() {
    busy.current = true
    setPhase('hit')
    if (setSound) {
      owed.current = !playClank()
      navigator.vibrate?.(30) // Android only: iPhones don't offer it to web pages
    }
    void open(300)
  }

  function send() {
    if (busy.current) return
    busy.current = true
    if (calm()) { void open(0); return }
    setPhase('held')
    glide(end(), Math.max(70, (1 - at.current / end()) * 300), (k) => k * k * (1.6 - 0.6 * k), hit)
  }

  function down(e: PointerEvent) {
    if (busy.current || !e.isPrimary || e.button !== 0) return
    cancelAnimationFrame(frame.current)
    swiped.current = false
    drag.current = { id: e.pointerId, x: e.clientX, from: at.current, lastX: e.clientX, lastT: e.timeStamp, speed: 0, moved: false }
    setPhase('held')
  }

  function move(e: PointerEvent) {
    const d = drag.current
    if (!d || busy.current || e.pointerId !== d.id) return
    if (!d.moved) {
      if (Math.abs(e.clientX - d.x) < 6) return
      d.moved = swiped.current = true
      try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* the finger is already gone */ }
    }
    const dt = e.timeStamp - d.lastT
    if (dt > 0) {
      d.speed = 0.6 * ((e.clientX - d.lastX) / dt) + 0.4 * d.speed
      d.lastX = e.clientX
      d.lastT = e.timeStamp
    }
    put(d.from + e.clientX - d.x)
    if (at.current >= end() - 1) { drag.current = null; hit() }
  }

  function up(e: PointerEvent, cancelled: boolean) {
    if (setSound && !cancelled) {
      const ctx = unlockAudio()
      if (owed.current) { owed.current = false; void ctx?.resume().then(() => { playClank() }) }
    }
    const d = drag.current
    if (!d || busy.current || e.pointerId !== d.id) return
    drag.current = null
    if (!d.moved && !cancelled) return // a tap: the click that follows sends it
    if (!cancelled && releaseStarts(at.current, end(), e.timeStamp - d.lastT > 90 ? 0 : d.speed)) { send(); return }
    setPhase('idle')
    if (calm()) put(0)
    else glide(0, 260, (k) => 1 - (1 - k) ** 3)
  }

  const shown = plates.slice(0, MAX_PLATES)
  return (
    <button type="button" aria-label={label} className={`start-bar ${phase}`}
      onPointerDown={down} onPointerMove={move} onPointerUp={(e) => up(e, false)} onPointerCancel={(e) => up(e, true)}
      onClick={() => { if (swiped.current) swiped.current = false; else send() }}>
      <span className="shaft" />
      <span className="sleeve" />
      <span ref={stack} className="stack">
        {shown.map((p, i) => <i key={i} className={p.done ? 'done' : ''} style={{ height: plateHeight(p.sets), width: shown.length > 7 ? 9 : 14 }} />)}
      </span>
      <span className="shoulder" />
      <span ref={say} className="say">{hint}</span>
      <span ref={puck} className="puck"><b /></span>
    </button>
  )
}
