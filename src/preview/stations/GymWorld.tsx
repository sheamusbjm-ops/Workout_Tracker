import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { QuietButton } from '../../components/kit'
import { usePlayerLook } from '../../components/playerLookContext'
import { dayStatuses, progressAt, station, STATIONS, type StationId } from '../../logic/stations'
import lockerClosed from './art/locker-closed.png'
import lockerOpen from './art/locker-open.png'
import radioOff from './art/radio-off.png'
import radioA from './art/radio-play-a.png'
import radioB from './art/radio-play-b.png'
import restBench from './art/rest-bench.png'
import room from './art/room.png'
import { gymMusic } from './gymMusic'
import { LIFT } from './lifts'
import { ART, Medal, stillNeeds } from './parts'
import { preview, useStations } from './store'
import { picture, sharp } from './sharp'
import { createWalker, FRAME, type Place, type Style } from './walker'
import { ROOM, spot, spotAt, SPOTS, START, type Facing, type SpotId } from './world'
import './stations.css'

const KEYS: Record<string, Facing> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Where the player was, so coming back from a station doesn't start at the door. */
let left: { place: Place; using: SpotId | null; style: Style } = { style: 'waves', place: { at: START, facing: 'down' }, using: null }

/** My Gym as a room to walk around in. Every machine is a button: the player walks over, then the box below speaks. */
export function GymWorld() {
  const look = usePlayerLook()
  const { record, today } = useStations()
  const [using, setUsing] = useState(left.using)
  const [style, setStyle] = useState(left.style)
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLCanvasElement>(null), floor = useRef<HTMLDivElement>(null)
  const [lifting, setLifting] = useState<StationId | null>(null)
  const walker = useRef<ReturnType<typeof createWalker>>(null)
  useEffect(() => { left = { ...left, using, style } }, [using, style])
  useEffect(() => {
    if (!look) return
    const w = createWalker({
      canvas: canvas.current!, stage: stage.current!, look, style, start: left.place, calm, lifting: setLifting,
      moved: (place) => { left = { ...left, place } },
    })
    walker.current = w
    return () => w.stop()
  }, [look, style])

  function visit(id: SpotId) {
    const s = spot(id)
    if (!walker.current) { setUsing(id); return }
    if (using !== id) setUsing(null)
    const machine = station(id)?.id
    if (machine) walker.current.prepare(machine)
    walker.current.walkTo(s.stand, s.facing, () => { setUsing(id); if (machine) walker.current?.lift(machine) })
  }
  function wear(next: Style) {
    // Turn around to show it.
    left = { ...left, place: { ...left.place, facing: 'down' } }
    setStyle(next)
  }
  function walkHere(e: React.MouseEvent) {
    const box = floor.current!.getBoundingClientRect()
    setUsing(null)
    walker.current?.walkTo({ x: e.clientX - box.left, y: e.clientY - box.top })
  }
  function onKey(e: React.KeyboardEvent, down: boolean) {
    const way = KEYS[e.key]
    if (!way || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    if (!down) { walker.current?.hold(null); return }
    if (e.repeat && !calm()) return
    setUsing(null)
    walker.current?.hold(way, () => setUsing(spotAt(left.place.at)?.id ?? null))
  }

  return (
    <div className="-mx-5 min-[390px]:-mx-6">
      <div role="group" aria-label="Your gym. Pick something to walk over to it, or use the arrow keys." tabIndex={0} onKeyDown={(e) => onKey(e, true)} onKeyUp={(e) => onKey(e, false)}
        onBlur={() => walker.current?.hold(null)} className="relative select-none overflow-hidden bg-raised outline-offset-[-3px]" style={{ height: ROOM.h }}>
        {/* Whole pixels from the left, so the art stays sharp at every width. */}
        <div ref={floor} onClick={walkHere} className="gym-floor absolute top-0" style={{ width: ROOM.w, height: ROOM.h }}>
          <SharpArt src={room} w={ROOM.w} h={ROOM.h} />
          {SPOTS.map((s) => {
            const at = station(s.id), top = at && progressAt(record, at, today).top
            return (
              <button key={s.id} type="button" onClick={(e) => { e.stopPropagation(); visit(s.id) }}
                aria-label={at ? `${at.name}, ${at.trains}. ${top ? `${top.name} medal` : 'No medal yet'}` : NAMES[s.id as keyof typeof NAMES]}
                className="absolute rounded-lg outline-offset-2 active:brightness-125" style={{ left: s.x - s.w / 2, top: s.y - s.h, width: s.w, height: s.h, zIndex: s.y }}>
                {s.id === 'radio' ? <Radio w={s.w} h={s.h} /> : (
                  <span className={lifting === s.id ? 'invisible' : ''}><SharpArt src={at ? ART[at.id] : s.id === 'rest' ? restBench : using === 'locker' ? lockerOpen : lockerClosed} w={s.w} h={s.h} /></span>
                )}
              </button>
            )
          })}
          {/* Above the weights, so a medal is never covered by a set. */}
          {STATIONS.map((at) => {
            const { top } = progressAt(record, at, today), s = spot(at.id)
            return top && <span key={at.id} className="pointer-events-none absolute" style={{ left: s.x - s.w / 2, top: s.y - 16, zIndex: s.y + 2 }}><Medal tier={top.id} earned /></span>
          })}
          <canvas ref={stage} aria-hidden hidden style={{ width: LIFT.w, height: LIFT.h }} className="pointer-events-none absolute left-0 top-0" />
          <canvas ref={canvas} aria-hidden style={{ width: FRAME.w, height: FRAME.h }} className="pointer-events-none absolute left-0 top-0" />
        </div>
      </div>
      <TalkBox using={using} onUse={visit} style={style} onStyle={wear} />
    </div>
  )
}

/** Art drawn at double size, kept ready so nothing blinks when it changes. */
const ready = new Map<string, HTMLCanvasElement>()
function SharpArt({ src, w, h }: { src: string; w: number; h: number }) {
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let gone = false
    const put = (art: HTMLCanvasElement) => box.current!.replaceChildren(art)
    const kept = ready.get(src)
    if (kept) { put(kept); return }
    void picture(src).then((image) => {
      const art = sharp(image)
      art.style.cssText = 'display:block;width:100%;height:100%'
      ready.set(src, art)
      if (!gone) put(art)
    }, () => { /* the button still has its name */ })
    return () => { gone = true }
  }, [src])
  return <span ref={box} aria-hidden className="block" style={{ width: w, height: h }} />
}

/** Its bars jump while music plays. */
function Radio({ w, h }: { w: number; h: number }) {
  const on = useSyncExternalStore(gymMusic.subscribe, gymMusic.get) === 'on'
  const [beat, setBeat] = useState(false)
  useEffect(() => {
    if (!on || calm()) return
    const timer = setInterval(() => setBeat((b) => !b), 300)
    return () => clearInterval(timer)
  }, [on])
  return <SharpArt src={!on ? radioOff : beat ? radioB : radioA} w={w} h={h} />
}

const NAMES = { locker: 'Locker: your outfits', radio: 'Gym radio', rest: 'Rest bench: log a rest day' }

/** The box under the room, as in old handheld games. Always there, so nothing jumps. */
function TalkBox({ using, onUse, style, onStyle }: { using: SpotId | null; onUse: (id: SpotId) => void; style: Style; onStyle: (style: Style) => void }) {
  const { record, today } = useStations()
  const music = useSyncExternalStore(gymMusic.subscribe, gymMusic.get)
  const at = station(using ?? undefined)
  let title = 'My Gym', words = 'Tap a machine to walk over and do a set.', action: ReactNode = null
  if (at) {
    const { top, next } = progressAt(record, at, today)
    title = at.name
    words = next ? `${top ? `You have ${top.name}. ` : ''}${next.name}: ${stillNeeds(next, at)}.` : 'Every medal earned. This one is all yours.'
    action = <a href={`#/gym/station/${at.id}`} className={LINK}>See medals</a>
  } else if (using === 'locker') {
    title = 'Locker'; words = `You’re wearing ${style === 'waves' ? 'Waves' : 'Headband'}. Your outfits hang in here too.`
    action = <>
      <QuietButton className="bg-control" onClick={() => onStyle(style === 'waves' ? 'headband' : 'waves')}>Try {style === 'waves' ? 'Headband' : 'Waves'}</QuietButton>
      <a href="#/gym/wardrobe" className={LINK}>Wardrobe</a>
    </>
  } else if (using === 'radio') {
    title = 'Gym radio'
    words = music === 'empty' ? 'Nothing but static. There’s no track yet.' : music === 'on' ? 'Turned up.' : 'Want some music? It only plays in My Gym.'
    if (music !== 'empty') action = <QuietButton onClick={() => (music === 'on' ? gymMusic.stop() : void gymMusic.start())}>{music === 'on' ? 'Turn off' : 'Turn on'}</QuietButton>
  } else if (using === 'rest') {
    const now = dayStatuses(record).get(today)
    title = 'Rest bench'
    words = now === 'trained' ? 'You trained today. Sit down, you earned it.' : now === 'rest' ? 'Rest day logged. Your streak goes on.' : 'Taking today off? A rest day keeps your streak going.'
    action = now === 'rest' ? <QuietButton onClick={() => preview.undoRest(today)}>Undo</QuietButton> : now ? null : <QuietButton onClick={preview.rest}>Log rest day</QuietButton>
  }
  return (
    <div className="talk-box flex min-h-42 flex-col gap-3 bg-raised p-4 min-[390px]:px-5">
      <div role="status" className="flex-1"><p className="font-semibold">{title}</p><p key={words} className="talk-words text-dim">{words}</p></div>
      <div className="flex min-h-11 items-center justify-end gap-2">
        {using ? action : <span className="text-sm text-dim">Tap the floor to walk around</span>}
        {at && <NextMachine from={using!} onUse={onUse} />}
      </div>
    </div>
  )
}
const LINK = 'flex min-h-11 items-center rounded-lg bg-accent px-4 font-semibold text-on-accent active:brightness-90'

function NextMachine({ from, onUse }: { from: SpotId; onUse: (id: SpotId) => void }) {
  const next = STATIONS[(STATIONS.findIndex((s) => s.id === from) + 1) % STATIONS.length]
  return <QuietButton className="order-first bg-control" onClick={() => onUse(next.id)}>Next machine</QuietButton>
}
