import { useEffect, useRef, useState } from 'react'
import type { Look } from '../db/types'
import { CELL, STILL } from '../logic/playerSheet'
import { drawFrame, idleSheet } from './playerSheets'

/** The square around the player when they stand and look at their watch. */
const CLOSE = { x: 46, y: 12, size: 68 }

function useCalm() {
  const [calm, setCalm] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const m = matchMedia('(prefers-reduced-motion: reduce)'), on = () => setCalm(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return calm
}

/** The moving player. Stands still for people who prefer that, and stops while nobody can see it. */
export function PlayerFigure({ look, className = '' }: { look: Look; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const calm = useCalm()
  const latest = useRef(look)
  useEffect(() => { latest.current = look })
  const redraw = useRef<() => void>(() => {})
  useEffect(() => { redraw.current() }, [look])

  useEffect(() => {
    const el = canvas.current!, pen = el.getContext('2d')!
    let frame = calm ? STILL : 0, timer = 0, onScreen = true, gone = false
    void idleSheet().then((sheet) => {
      if (gone) return
      const draw = () => drawFrame(pen, sheet, latest.current, frame, CLOSE)
      const step = () => {
        frame = (frame + 1) % CELL.frames
        if (!sheet.still[frame]) draw()
      }
      const run = () => {
        clearInterval(timer)
        timer = !calm && onScreen && !document.hidden && !gone ? window.setInterval(step, CELL.ms) : 0
      }
      const watch = new IntersectionObserver((e) => { onScreen = e[e.length - 1].isIntersecting; run() })
      redraw.current = draw
      draw(); run()
      watch.observe(el)
      // One canvas pixel for each screen pixel, so the art is never stretched unevenly.
      const fit = new ResizeObserver(() => {
        const box = el.getBoundingClientRect(), w = Math.round(box.width * devicePixelRatio), h = Math.round(box.height * devicePixelRatio)
        if (w === 0 || (w === el.width && h === el.height)) return
        el.width = w; el.height = h
        draw()
      })
      fit.observe(el)
      document.addEventListener('visibilitychange', run)
      stop = () => { watch.disconnect(); fit.disconnect(); document.removeEventListener('visibilitychange', run) }
    }).catch(() => { /* the picture didn't load: the portrait is still there without it */ })
    let stop = () => {}
    return () => { gone = true; clearInterval(timer); stop(); redraw.current = () => {} }
  }, [calm])

  return (
    <canvas ref={canvas} aria-hidden
      className={`pointer-events-none select-none [image-rendering:pixelated] ${className}`} />
  )
}
