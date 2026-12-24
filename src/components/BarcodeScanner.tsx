import { useEffect, useRef, useState } from 'react'
import { prepareZXingModule, readBarcodes, type ReaderOptions } from 'zxing-wasm/reader'
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'
import { readBarcodeText } from '../logic/barcode'
import { Button } from './ui'

// The reader ships with the app. Without this line it would be fetched from a public server.
prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } })

const OPTIONS: ReaderOptions = { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, maxNumberOfSymbols: 1 }

async function read(image: ImageData | Blob): Promise<string | null> {
  for (const r of await readBarcodes(image, OPTIONS)) {
    const code = r.isValid ? readBarcodeText(r.text, r.format) : null
    if (code) return code
  }
  return null
}

type Problem = 'blocked' | 'none' | 'failed'
const PROBLEMS: Record<Problem, string> = {
  blocked: 'SHEA can’t use the camera. Allow it for this site in your browser’s settings, or take a photo of the barcode instead.',
  none: 'No camera found. You can use a photo of the barcode, or type its number.',
  failed: 'The camera didn’t start. Close other apps that use it, or take a photo of the barcode instead.',
}

/** Full-screen camera. Frames are read on the phone and never saved or sent. */
export function BarcodeScanner({ onFound, onClose }: { onFound: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const track = useRef<MediaStreamTrack | null>(null)
  const found = useRef(onFound)
  useEffect(() => { found.current = onFound })
  const [problem, setProblem] = useState<Problem | null>(null)
  const [photoMiss, setPhotoMiss] = useState(false)
  const [light, setLight] = useState<boolean | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | null = null
    let timer = 0
    const el = video.current!
    const stop = () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); track.current = null; el.srcObject = null }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) return setProblem('none')
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } })
        if (stopped) return s.getTracks().forEach((t) => t.stop())
        stream = s
        track.current = s.getVideoTracks()[0]
        const can = track.current.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined
        setLight(can?.torch ? false : null)
        el.srcObject = s
        await el.play()
      } catch (e) {
        if (stopped) return
        const name = e instanceof DOMException ? e.name : ''
        return setProblem(name === 'NotAllowedError' || name === 'SecurityError' ? 'blocked' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'none' : 'failed')
      }
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!
      let last: string | null = null
      const tick = async () => {
        if (stopped) return
        if (el.readyState >= 2 && el.videoWidth > 0) {
          // Only the middle band, where the frame is drawn, at a size that keeps old phones quick.
          const w = el.videoWidth, h = Math.min(el.videoHeight, Math.round(el.videoWidth * 0.7)), scale = Math.min(1, 1280 / w)
          canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale)
          ctx.drawImage(el, 0, (el.videoHeight - h) / 2, w, h, 0, 0, canvas.width, canvas.height)
          try {
            const code = await read(ctx.getImageData(0, 0, canvas.width, canvas.height))
            if (stopped) return
            // Two matching reads in a row, so a blurry frame can't log the wrong product.
            if (code && code === last) { stop(); navigator.vibrate?.(60); found.current(code); return }
            if (code) last = code
          } catch { if (!stopped) { stop(); setProblem('failed') } return }
        }
        timer = window.setTimeout(tick, 120)
      }
      void tick()
    }
    // The camera light must not stay on when the app goes to the background.
    const onHide = () => { if (document.hidden) stop(); else if (stopped) setAttempt((n) => n + 1) }
    document.addEventListener('visibilitychange', onHide)
    void start()
    return () => { document.removeEventListener('visibilitychange', onHide); stop() }
  }, [attempt])

  async function toggleLight() {
    try {
      await track.current?.applyConstraints({ advanced: [{ torch: !light } as MediaTrackConstraintSet] })
      setLight(!light)
    } catch { setLight(null) }
  }
  async function photo(file: File | undefined) {
    if (!file) return
    setPhotoMiss(false)
    const code = await read(file).catch(() => null)
    if (code) onFound(code); else setPhotoMiss(true)
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Scan a barcode" className="fixed inset-0 z-30 flex flex-col bg-black pt-safe">
      <div className="z-10 flex items-center justify-between px-4 pt-3">
        <h2 className="text-xl font-bold">Scan a barcode</h2>
        <div className="flex gap-2">
          {light !== null && <Button aria-pressed={light} onClick={toggleLight}>{light ? 'Light off' : 'Light on'}</Button>}
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </div>
      <div className="relative mt-3 min-h-0 flex-1 overflow-hidden">
        <video ref={video} playsInline muted aria-hidden className={`absolute inset-0 h-full w-full object-cover ${problem ? 'invisible' : ''}`} />
        {!problem && (
          <div aria-hidden className="absolute left-1/2 top-1/2 h-40 w-[82%] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border-2 border-zinc-100 shadow-[0_0_0_100vmax_rgba(0,0,0,0.5)]" />
        )}
        {problem && <p role="alert" className="mx-auto mt-10 max-w-md px-6 text-center text-zinc-200">{PROBLEMS[problem]}</p>}
      </div>
      <div className="z-10 mx-auto w-full max-w-xl bg-black px-4 pt-3 pb-safe">
        <p className="text-center text-sm text-zinc-300" role="status">
          {photoMiss ? 'No barcode found in that photo. Get closer, with the whole code in view.' : problem ? '' : 'Hold the barcode inside the box. The picture stays on this phone.'}
        </p>
        <label className="my-3 flex min-h-12 cursor-pointer items-center justify-center rounded-xl bg-zinc-800 px-4 focus-within:ring-2 focus-within:ring-zinc-400">
          Use a photo instead
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => { void photo(e.target.files?.[0]); e.target.value = '' }} />
        </label>
      </div>
    </div>
  )
}
