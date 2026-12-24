import bench1 from '../assets/gym/bench1.webp'
import bench2 from '../assets/gym/bench2.webp'
import bench3 from '../assets/gym/bench3.webp'
import coinArt from '../assets/gym/coin.webp'
import decor1 from '../assets/gym/decor1.webp'
import decor2 from '../assets/gym/decor2.webp'
import decor3 from '../assets/gym/decor3.webp'
import power1 from '../assets/gym/power1.webp'
import power2 from '../assets/gym/power2.webp'
import power3 from '../assets/gym/power3.webp'
import rack1 from '../assets/gym/rack1.webp'
import rack2 from '../assets/gym/rack2.webp'
import rack3 from '../assets/gym/rack3.webp'
import room from '../assets/gym/room.webp'
import kitchen from '../assets/player/kitchen.webp'
import { gymItem, STAGES, type Spot } from '../logic/gym'
import type { Act } from '../logic/playerSheet'
import { PlayerFigure, usePlayedActs } from './PlayerFigure'
import { usePlayerLook } from './playerLookContext'

/** Each item's levels, and where it stands. The rack pictures are as big as the room, so they need no place. */
const ART: Record<string, { levels: readonly string[]; at?: string }> = {
  'dumbbell-rack': { levels: [rack1, rack2, rack3] },
  bench: { levels: [bench1, bench2, bench3], at: 'left-[62.4%] top-[59.9%] w-[30.6%]' },
  'power-rack': { levels: [power1, power2, power3], at: 'left-[57%] top-[33.3%] w-[33.8%]' },
}
const DECOR = [undefined, decor1, decor2, decor3]
const NOTHING: readonly Act[] = []
const DOING: Record<Act, string> = { train: 'lifting dumbbells', eat: 'having a meal in the kitchen', 'check-in': 'writing in a journal', idle: 'checking your watch' }
const layer = 'pointer-events-none absolute inset-0 h-full w-full select-none [image-rendering:pixelated]'

/** What to draw in a spot. Level 0 = locked, so the spot looks empty. */
export type Standing = Record<Spot, { id: string; level: number } | null>
export function standing(gym: { room: Record<Spot, string | null>; items: readonly { id: string; level: number }[] }): Standing {
  const at = (spot: Spot) => gym.items.find((i) => i.id === gym.room[spot]) ?? null
  return { front: at('front'), back: at('back') }
}

function Item({ id, level }: { id: string; level: number }) {
  const { levels, at } = ART[id]
  // All levels stay loaded, so switching the preview never flashes.
  return levels.map((src, i) => (
    <img key={src} src={src} alt=""
      className={`${at ? `pointer-events-none absolute select-none [image-rendering:pixelated] ${at}` : layer} motion-safe:transition-opacity motion-safe:duration-300 ${level === i + 1 ? '' : 'opacity-0'}`} />
  ))
}

/** The room with the player in it. `acts` is what they do first, before standing around. */
export function GymRoom({ stage, items, acts = NOTHING, children }: { stage: number; items: Standing; acts?: readonly Act[]; children?: React.ReactNode }) {
  const look = usePlayerLook()
  const { act, next } = usePlayedActs(acts)
  const names = [items.front, items.back].flatMap((i) => (i && i.level > 0 ? [`${gymItem(i.id)!.levels[i.level - 1].name} ${gymItem(i.id)!.name.toLowerCase()}`] : []))
  return (
    // Edge to edge on phones: undo the page's side gutters.
    <div role="img" aria-label={`Your gym, ${STAGES[stage].name} room: you ${DOING[act]}, ${names.join(' and ') || 'no equipment out yet'}`}
      className="relative -mx-5 aspect-[595/516] overflow-hidden bg-raised min-[390px]:-mx-6">
      <img src={room} alt="" className={layer} />
      {DECOR[stage] && <img src={DECOR[stage]} alt="" className={layer} />}
      {items.back && <Item {...items.back} />}
      {items.front && <Item {...items.front} />}
      {act === 'eat' && <img src={kitchen} alt="" className={layer} />}
      {/* The sheets are drawn for a wide room, so the figure's box is wider than this one. */}
      {look && <PlayerFigure look={look} act={act} onLoop={next}
        className={`absolute max-w-none ${act === 'eat' ? 'left-[-36.7%] top-0 h-full w-[173.4%]' : 'left-[-27.4%] top-[21.3%] h-[77.5%] w-[134.5%]'}`} />}
      {children}
    </div>
  )
}

export function Coins({ n, className = '' }: { n: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 align-middle tabular-nums ${className}`}>
      <img src={coinArt} alt="" width={24} height={25} className="[image-rendering:pixelated]" />
      {n.toLocaleString()}<span className="sr-only"> {n === 1 ? 'coin' : 'coins'}</span>
    </span>
  )
}

/** Back, title and coin balance: the header of every My Gym screen. The balance shows nowhere else in the app. */
export function GymHeader({ back, backLabel, coins }: { back: string; backLabel: string; coins: number | undefined }) {
  return (
    <header className="grid min-h-14 grid-cols-[1fr_auto_1fr] items-center pt-3 pb-2">
      <a href={back} aria-label={backLabel} className="-ml-3 flex h-11 w-11 items-center justify-center">
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
      </a>
      <span className="text-lg font-semibold">My Gym</span>
      <span className="justify-self-end">{coins !== undefined && <Coins n={coins} className="text-lg font-semibold" />}</span>
    </header>
  )
}
