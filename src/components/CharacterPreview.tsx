import { usePlayerLook } from './playerLookContext'
import { PlayerAvatar } from './PlayerAvatar'
import { PlayerFigure } from './PlayerFigure'

/** Portrait and moving player side by side, both with the saved look. */
export function CharacterPreview({ className = '' }: { className?: string }) {
  const look = usePlayerLook()
  return (
    <div className={`mx-auto grid max-w-sm grid-cols-2 gap-3 ${className}`}>
      <PlayerAvatar size={180} view="full" className="aspect-square !h-auto w-full" />
      <div className="aspect-square overflow-hidden rounded-3xl bg-[#fef0e0]">{look && <PlayerFigure look={look} act="idle" close className="h-full w-full" />}</div>
    </div>
  )
}
