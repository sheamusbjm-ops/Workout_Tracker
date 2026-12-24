import { useEffect, useRef } from 'react'

const SHOWN_MS = 800

/** A checkmark over the workout when an exercise is finished. Taps go through it, and it holds nothing up. */
export function DoneCheck({ name, onEnd }: { name: string; onEnd: () => void }) {
  const end = useRef(onEnd)
  useEffect(() => { end.current = onEnd })
  useEffect(() => { const t = setTimeout(() => end.current(), SHOWN_MS); return () => clearTimeout(t) }, [])
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center pb-40">
      <span role="status" className="sr-only">{name} done</span>
      <span className="done-pop flex h-28 w-28 items-center justify-center rounded-full bg-accent text-on-accent shadow-2xl" aria-hidden>
        <svg viewBox="0 0 24 24" className="h-16 w-16" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
          <path className="done-draw" pathLength={1} d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
    </div>
  )
}
