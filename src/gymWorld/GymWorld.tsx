import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { QuietButton } from '../components/kit'
import { usePlayerLook } from '../components/playerLookContext'
import type { Gym } from '../db/gym'
import { itemAt } from '../logic/gym'
import { station, STATIONS, type StationId } from '../logic/stations'
import neon from './art/decor-neon.png'
import tally from './art/decor-tally.png'
import tallyFull from './art/decor-tally-full.png'
import trophies from './art/decor-trophies.png'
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
import { SharpArt } from './SharpArt'
import { createWalker, FRAME, type Place } from './walker'
import { ROOM, spot, spotAt, SPOTS, START, type Facing, type SpotId } from './world'
import './stations.css'

const KEYS: Record<string, Facing> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Where the player was, so coming back from a station doesn't start at the door. */
let left: { place: Place; using: SpotId | null } = { place: { at: START, facing: 'down' }, using: null }
/** The day the player last acted out today's workout by themselves. Once a day is enough. */
let actedOut = ''

/** What the room gets with every stage, by the wall or the locker. The pictures come from the earlier room. */
const DECOR: readonly { src: string; from: number; until?: number; x: number; y: number; w: number; h: number }[] = [
  { src: tally, from: 1, until: 1, x: 431, y: 82, w: 28, h: 38 },
  { src: tallyFull, from: 2, x: 429, y: 80, w: 20, h: 40 },
  { src: trophies, from: 2, x: 268, y: 12, w: 40, h: 34 },
  { src: neon, from: 3, x: 318, y: 26, w: 100, h: 32 },
]

export const levelAt = (gym: Gym, id: StationId) => Math.max(1, gym.items.find((i) => i.id === itemAt(id).id)!.level)

interface Props { gym: Gym; today: string; onRest: () => void; onUndo: () => void }

/** My Gym as a room to walk around in. Every machine is a button: the player walks over, then the box below speaks. */
export function GymWorld({ gym, today, onRest, onUndo }: Props) {
  const look = usePlayerLook()
  const [using, setUsing] = useState(left.using)
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLCanvasElement>(null), floor = useRef<HTMLDivElement>(null)
  const [lifting, setLifting] = useState<StationId | null>(null)
  const walker = useRef<ReturnType<typeof createWalker>>(null)
  const latest = useRef(gym)
  useEffect(() => { latest.current = gym })
  useEffect(() => { left = { ...left, using } }, [using])
  useEffect(() => {
    if (!look) return
    const w = createWalker({
      canvas: canvas.current!, stage: stage.current!, look, levelOf: (id) => levelAt(latest.current, id), start: left.place, calm, lifting: setLifting,
      moved: (place) => { left = { ...left, place } },
    })
    walker.current = w
    return () => w.stop()
  }, [look])

  function visit(id: SpotId) {
    const s = spot(id)
    if (!walker.current) { setUsing(id); return }
    if (using !== id) setUsing(null)
    const machine = station(id)?.id
    if (machine) walker.current.prepare(machine)
    walker.current.walkTo(s.stand, s.facing, () => { setUsing(id); if (machine) walker.current?.lift(machine) })
  }
  const act = useEffectEvent(() => {
    if (!gym.trainedAt || actedOut === today || calm() || left.using) return
    actedOut = today
    visit(gym.trainedAt)
  })
  // Trained today? Then that's what the player does first.
  useEffect(() => { if (look) act() }, [look])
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
          {DECOR.filter((d) => gym.stage >= d.from && gym.stage <= (d.until ?? gym.stage)).map((d) => (
            <img key={d.src} src={d.src} alt="" draggable={false} className="pointer-events-none absolute" style={{ left: d.x, top: d.y, width: d.w, height: d.h, zIndex: d.src === trophies ? spot('locker').y + 1 : 0 }} />
          ))}
          {SPOTS.map((s) => {
            const at = station(s.id), top = at && gym.stations.find((p) => p.station.id === at.id)!.top
            return (
              <button key={s.id} type="button" onClick={(e) => { e.stopPropagation(); visit(s.id) }}
                aria-label={at ? `${at.name}, ${at.trains}. ${top ? `${top.name} medal` : 'No medal yet'}` : NAMES[s.id as keyof typeof NAMES]}
                className="absolute rounded-lg outline-offset-2 active:brightness-125" style={{ left: s.x - s.w / 2, top: s.y - s.h, width: s.w, height: s.h, zIndex: s.y }}>
                {s.id === 'radio' ? <Radio w={s.w} h={s.h} /> : (
                  <span className={lifting === s.id ? 'invisible' : ''}><SharpArt level={at ? levelAt(gym, at.id) : undefined} src={at ? ART[at.id] : s.id === 'rest' ? restBench : using === 'locker' ? lockerOpen : lockerClosed} w={s.w} h={s.h} /></span>
                )}
              </button>
            )
          })}
          {/* Above the weights, so a medal is never covered by a set. */}
          {gym.stations.map(({ station: at, top }) => {
            const s = spot(at.id)
            return top && <span key={at.id} className="pointer-events-none absolute" style={{ left: s.x - s.w / 2, top: s.y - 16, zIndex: s.y + 2 }}><Medal tier={top.id} earned /></span>
          })}
          <canvas ref={stage} aria-hidden hidden style={{ width: LIFT.w, height: LIFT.h }} className="pointer-events-none absolute left-0 top-0" />
          <canvas ref={canvas} aria-hidden style={{ width: FRAME.w, height: FRAME.h }} className="pointer-events-none absolute left-0 top-0" />
        </div>
      </div>
      <TalkBox using={using} onUse={visit} gym={gym} today={today} onRest={onRest} onUndo={onUndo} />
    </div>
  )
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
function TalkBox({ using, onUse, gym, today, onRest, onUndo }: Props & { using: SpotId | null; onUse: (id: SpotId) => void }) {
  const music = useSyncExternalStore(gymMusic.subscribe, gymMusic.get)
  const at = station(using ?? undefined)
  let title = 'My Gym', words = 'Tap a machine to walk over and do a set.', action: ReactNode = null
  if (at) {
    const { top, next } = gym.stations.find((p) => p.station.id === at.id)!
    title = at.name
    words = next ? `${top ? `You have ${top.name}. ` : ''}${next.name}: ${stillNeeds(next, at)}.` : 'Every medal earned. This one is all yours.'
    action = <a href={`#/gym/station/${at.id}`} className={LINK}>See medals</a>
  } else if (using === 'locker') {
    title = 'Locker'; words = 'Your outfits hang in here. Your character’s look is yours to change too.'
    action = <>
      <a href="#/gym/character" className="flex min-h-11 items-center rounded-lg bg-control px-4">Edit character</a>
      <a href="#/gym/wardrobe" className={LINK}>Wardrobe</a>
    </>
  } else if (using === 'radio') {
    title = 'Gym radio'
    words = music === 'empty' ? 'Nothing but static. There’s no track yet.' : music === 'on' ? 'Turned up.' : 'Want some music? It only plays in My Gym.'
    if (music !== 'empty') action = <QuietButton onClick={() => (music === 'on' ? gymMusic.stop() : void gymMusic.start())}>{music === 'on' ? 'Turn off' : 'Turn on'}</QuietButton>
  } else if (using === 'rest') {
    const now = gym.days.get(today)
    title = 'Rest bench'
    words = now === 'trained' ? 'You trained today. Sit down, you earned it.' : now === 'rest' ? 'Rest day logged. Your streak goes on.' : 'Taking today off? A rest day keeps your streak going.'
    action = now === 'rest' ? <QuietButton onClick={onUndo}>Undo</QuietButton> : now ? null : <QuietButton onClick={onRest}>Log rest day</QuietButton>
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
