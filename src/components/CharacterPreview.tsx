import type { Look } from '../db/types'
import { usePlayerLook } from './playerLookContext'
import { PlayerAvatar } from './PlayerAvatar'
import { PlayerFigure } from './PlayerFigure'

/** Portrait and moving player side by side, both with the saved look, or with `trying` before it is saved. */
export function CharacterPreview({ trying, className = '' }: { trying?: Look; className?: string }) {
  const saved = usePlayerLook()
  const look = trying ?? saved
  return (
    <div className={`mx-auto grid max-w-sm grid-cols-2 gap-3 ${className}`}>
      <PlayerAvatar size={180} view="full" look={trying} className="aspect-square !h-auto w-full" />
      <div className="aspect-square overflow-hidden rounded-3xl bg-[#fef0e0]">{look && <PlayerFigure look={look} act="idle" close className="h-full w-full" />}</div>
    </div>
  )
}
