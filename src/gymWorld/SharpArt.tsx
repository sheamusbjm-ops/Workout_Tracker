import { useEffect, useRef } from 'react'
import { inMetal, picture, sharp } from './sharp'

/** Art kept ready, so nothing blinks when it changes. */
const ready = new Map<string, HTMLCanvasElement>()

/** A picture drawn for exactly this screen's pixels. `level` is for machines: bare steel, red, gold. */
export function SharpArt({ src, w, h, level = 2, scale = 1 }: { src: string; w: number; h: number; level?: number; scale?: number }) {
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let gone = false
    const key = `${src} ${level} ${scale} ${window.devicePixelRatio}`
    const put = (art: HTMLCanvasElement) => box.current!.replaceChildren(art)
    const kept = ready.get(key)
    if (kept) { put(kept); return }
    void picture(src).then((image) => {
      const art = sharp(inMetal(image, level), undefined, scale)
      art.style.cssText = 'display:block;width:100%;height:100%'
      ready.set(key, art)
      if (!gone) put(art)
    }, () => { /* the words beside it still say what it is */ })
    return () => { gone = true }
  }, [src, level, scale])
  return <span ref={box} aria-hidden className="block shrink-0" style={{ width: w, height: h }} />
}
