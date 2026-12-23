import { CoachAvatarPixel, type CoachView } from './CoachAvatarPixel'
import sheaFace from '../assets/coach/shea-face.webp'
import sheaFull from '../assets/coach/shea-full.webp'

export type { CoachView }

/** Which drawing of SHEA the app shows. 'pixel' brings back the earlier game character. */
const STYLE: 'art' | 'pixel' = 'art'

type Props = {
  /** Rendered width and height in pixels. */
  size?: number
  /** `face` for chat and small spots, `bust` and `full` show the whole flex. */
  view?: CoachView
  className?: string
}

/** SHEA, the coach. Small sizes show a face crop so it stays readable; large ones show the full artwork. */
export function CoachAvatar({ size = 48, view = size < 96 ? 'face' : 'full', className = '' }: Props) {
  if (STYLE === 'pixel') return <CoachAvatarPixel size={size} view={view} className={className} />
  const face = view === 'face'
  return (
    <img
      src={face ? sheaFace : sheaFull}
      alt="SHEA, your coach"
      width={size}
      height={size}
      draggable={false}
      className={`shrink-0 select-none object-cover ${face ? 'rounded-full' : 'rounded-3xl'} ${className}`}
    />
  )
}
