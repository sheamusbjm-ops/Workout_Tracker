import coinArt from '../assets/gym/coin.webp'
import decor1 from '../assets/gym/decor1.webp'
import decor2 from '../assets/gym/decor2.webp'
import decor3 from '../assets/gym/decor3.webp'
import rack1 from '../assets/gym/rack1.webp'
import rack2 from '../assets/gym/rack2.webp'
import rack3 from '../assets/gym/rack3.webp'
import room from '../assets/gym/room.webp'
import kitchen from '../assets/player/kitchen.webp'
import { gymItem, STAGES } from '../logic/gym'
import type { Act } from '../logic/playerSheet'
import { PlayerFigure, usePlayedActs } from './PlayerFigure'
import { usePlayerLook } from './playerLookContext'

const RACKS = [rack1, rack2, rack3]
const DECOR = [undefined, decor1, decor2, decor3]
const NOTHING: readonly Act[] = []
const DOING: Record<Act, string> = { train: 'lifting dumbbells', eat: 'having a meal in the kitchen', 'check-in': 'writing in a journal', idle: 'checking your watch' }
const layer = 'pointer-events-none absolute inset-0 h-full w-full select-none [image-rendering:pixelated]'

/** The room with the player in it. `rack` is a level, 0 = empty spot. `acts` is what they do first, before standing around. */
export function GymRoom({ stage, rack, acts = NOTHING, children }: { stage: number; rack: number; acts?: readonly Act[]; children?: React.ReactNode }) {
  const look = usePlayerLook()
  const { act, next } = usePlayedActs(acts)
  const rackName = rack > 0 ? `${gymItem('dumbbell-rack')!.levels[rack - 1].name} dumbbell rack` : 'an empty spot for a dumbbell rack'
  return (
    // Edge to edge on phones: undo the page's side gutters.
    <div role="img" aria-label={`Your gym, ${STAGES[stage].name} room: you ${DOING[act]}, ${rackName}`}
      className="relative -mx-5 aspect-[595/516] overflow-hidden bg-raised min-[390px]:-mx-6">
      <img src={room} alt="" className={layer} />
      {DECOR[stage] && <img src={DECOR[stage]} alt="" className={layer} />}
      {/* All levels stay loaded, so switching the preview never flashes. */}
      {RACKS.map((src, i) => (
        <img key={src} src={src} alt="" className={`${layer} motion-safe:transition-opacity motion-safe:duration-300 ${rack === i + 1 ? '' : 'opacity-0'}`} />
      ))}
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
