import { useMemo } from 'react'
import type { Look } from '../db/types'
import { lookImage, type LookView } from '../logic/look'

export type PictureProps = {
  /** Rendered width and height in pixels. */
  size?: number
  /** `face` for chat and small spots, `full` shows the whole flex. */
  view?: LookView
  /** Leave empty when text beside the picture already says who it is. */
  alt?: string
  className?: string
}

/** A character's picture. Use CoachAvatar or PlayerAvatar, which know whose look to show. */
export function CharacterImage({ look, size = 48, view = size < 96 ? 'face' : 'full', alt = '', className = '' }: PictureProps & { look: Look | null }) {
  const src = useMemo(() => look && lookImage(look, view), [look, view])
  // Hold the space while a saved look loads, so the starting one never flashes first.
  if (!src) return <span className={`block shrink-0 ${className}`} style={{ width: size, height: size }} />
  return (
    <img src={src} alt={alt} width={size} height={size} draggable={false}
      className={`shrink-0 select-none ${view === 'face' ? 'rounded-full' : 'rounded-3xl'} ${className}`} />
  )
}
