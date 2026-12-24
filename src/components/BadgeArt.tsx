import art from '../assets/player/badges.png'
import { BADGES, type BadgeId } from '../logic/badges'

/** One badge, 32 pixels drawn at `size`. It turns when `moving`, and only for people who like motion. */
export function BadgeArt({ id, size, moving = false, earned = true }: { id: BadgeId; size: number; moving?: boolean; earned?: boolean }) {
  const column = BADGES.findIndex((b) => b.id === id)
  return (
    <span aria-hidden className={`block shrink-0 [image-rendering:pixelated] ${moving ? 'badge-turn' : ''} ${earned ? '' : 'opacity-35 grayscale'}`}
      style={{ width: size, height: size, backgroundImage: `url(${art})`, backgroundSize: '300% 2400%', backgroundPositionX: `${column * 50}%`, backgroundPositionY: 0 }} />
  )
}
