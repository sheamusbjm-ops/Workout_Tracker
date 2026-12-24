import { useMemo } from 'react'
import type { CoachLook } from '../db/types'
import { coachImage, type CoachView } from '../logic/coachLook'
import { useCoachLook } from './coachLookContext'

type Props = {
  /** Rendered width and height in pixels. */
  size?: number
  /** `face` for chat and small spots, `full` shows the whole flex. */
  view?: CoachView
  /** Show this look instead of the saved one, for previews while choosing. */
  look?: CoachLook
  /** Leave empty when text beside the picture already says what it is. */
  alt?: string
  className?: string
}

/** SHEA, the coach, the way this person designed them. */
export function CoachAvatar({ size = 48, view = size < 96 ? 'face' : 'full', look, alt = 'SHEA, your coach', className = '' }: Props) {
  const saved = useCoachLook()
  const shown = look ?? saved
  const src = useMemo(() => shown && coachImage(shown, view), [shown, view])
  // Hold the space while the saved look loads, so the default coach never flashes first.
  if (!src) return <span className={`block shrink-0 ${className}`} style={{ width: size, height: size }} />
  return (
    <img src={src} alt={alt} width={size} height={size} draggable={false}
      className={`shrink-0 select-none ${view === 'face' ? 'rounded-full' : 'rounded-3xl'} ${className}`} />
  )
}
