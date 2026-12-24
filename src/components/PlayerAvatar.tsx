import { useMemo } from 'react'
import type { Look } from '../db/types'
import { lookImage, type LookView } from '../logic/look'
import { usePlayerLook } from './playerLookContext'

type Props = {
  /** Rendered width and height in pixels. */
  size?: number
  /** `face` for small spots, `full` shows the whole flex. */
  view?: LookView
  /** Show this look instead of the saved one, for previews while choosing. */
  look?: Look
  /** Leave empty when text beside the picture already says what it is. */
  alt?: string
  className?: string
}

/** The player, this person's own character. */
export function PlayerAvatar({ size = 48, view = size < 96 ? 'face' : 'full', look, alt = 'Your character', className = '' }: Props) {
  const saved = usePlayerLook()
  const shown = look ?? saved
  const src = useMemo(() => shown && lookImage(shown, view), [shown, view])
  // Hold the space while the saved look loads, so the starting one never flashes first.
  if (!src) return <span className={`block shrink-0 ${className}`} style={{ width: size, height: size }} />
  return (
    <img src={src} alt={alt} width={size} height={size} draggable={false}
      className={`shrink-0 select-none ${view === 'face' ? 'rounded-full' : 'rounded-3xl'} ${className}`} />
  )
}
