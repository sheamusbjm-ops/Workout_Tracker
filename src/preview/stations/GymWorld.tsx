import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { QuietButton } from '../../components/kit'
import { usePlayerLook } from '../../components/playerLookContext'
import { dayStatuses, progressAt, station, STATIONS } from '../../logic/stations'
import locker from './art/locker.png'
import radio from './art/radio.png'
import rest from './art/rest.png'
import room from './art/world.webp'
import { gymMusic } from './gymMusic'
import { ART, DETAILED, Medal, stillNeeds } from './parts'
import { preview, useStations } from './store'
import { picture, sharp } from './sharp'
import { createWalker, FRAME, type Place, type Style } from './walker'
import { ROOM, spot, spotAt, SPOTS, START, type Facing, type SpotId } from './world'
import './stations.css'

const PICTURE: Record<SpotId, string> = { ...ART, locker, radio, rest }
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
  const canvas = useRef<HTMLCanvasElement>(null), floor = useRef<HTMLDivElement>(null)
  const walker = useRef<ReturnType<typeof createWalker>>(null)
  useEffect(() => { left = { ...left, using, style } }, [using, style])
  useEffect(() => {
    if (!look) return
    const w = createWalker(canvas.current!, look, style, left.place, calm, (place) => { left = { ...left, place } })
    walker.current = w
    return () => w.stop()
  }, [look, style])

  function visit(id: SpotId) {
    const s = spot(id)
    if (!walker.current) { setUsing(id); return }
    if (using !== id) setUsing(null)
    walker.current.walkTo(s.stand, s.facing, () => setUsing(id))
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
        <div ref={floor} onClick={walkHere} className="gym-floor absolute top-0" style={{ width: ROOM.w, height: ROOM.h, backgroundImage: `url(${room})` }}>
          {SPOTS.map((s) => {
            const at = station(s.id), top = at && progressAt(record, at, today).top
            return (
              <button key={s.id} type="button" onClick={(e) => { e.stopPropagation(); visit(s.id) }}
                aria-label={at ? `${at.name}, ${at.trains}. ${top ? `${top.name} medal` : 'No medal yet'}` : NAMES[s.id as keyof typeof NAMES]}
                className="absolute rounded-lg outline-offset-2 active:brightness-125" style={{ left: s.x - s.w / 2, top: s.y - s.h, width: s.w, height: s.h, zIndex: s.y }}>
                {DETAILED.has(s.id) ? <SharpArt src={PICTURE[s.id]} w={s.w} h={s.h} /> : <img src={PICTURE[s.id]} alt="" width={s.w} height={s.h} draggable={false} className="[image-rendering:pixelated]" />}
                {top && <span className="pointer-events-none absolute -bottom-6 left-0"><Medal tier={top.id} earned /></span>}
              </button>
            )
          })}
          <canvas ref={canvas} aria-hidden style={{ width: FRAME.w, height: FRAME.h }} className="pointer-events-none absolute left-0 top-0" />
        </div>
      </div>
      <TalkBox using={using} onUse={visit} style={style} onStyle={wear} />
    </div>
  )
}

/** A machine drawn at double size. */
function SharpArt({ src, w, h }: { src: string; w: number; h: number }) {
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let gone = false
    void picture(src).then((image) => {
      if (gone) return
      const art = sharp(image)
      art.style.cssText = 'width:100%;height:100%'
      box.current!.replaceChildren(art)
    }, () => { /* the button still has its name */ })
    return () => { gone = true }
  }, [src])
  return <span ref={box} aria-hidden className="block" style={{ width: w, height: h }} />
}

const NAMES = { locker: 'Locker: your outfits', radio: 'Gym radio', rest: 'Rest bench: log a rest day' }

/** The box under the room, as in old handheld games. Always there, so nothing jumps. */
function TalkBox({ using, onUse, style, onStyle }: { using: SpotId | null; onUse: (id: SpotId) => void; style: Style; onStyle: (style: Style) => void }) {
  const { record, today } = useStations()
  const music = useSyncExternalStore(gymMusic.subscribe, gymMusic.get)
  const at = station(using ?? undefined)
  let title = 'My Gym', words = 'Tap a machine to walk over to it.', action: ReactNode = null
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
