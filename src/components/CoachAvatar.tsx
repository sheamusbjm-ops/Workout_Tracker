import face from '../assets/coach/face.webp'
import full from '../assets/coach/full.webp'

type Props = {
  /** Rendered height in pixels, and width for `face`. */
  size?: number
  /** `face` for chat and small spots, `full` for the whole figure. */
  view?: 'face' | 'full'
  /** Leave empty when text beside the picture already says who it is. */
  alt?: string
  className?: string
}

/** Coach SHEA. One fixed look for everyone; nothing a person picks for their player changes it. Cut by tools/coach_art.py. */
export function CoachAvatar({ size = 48, view = 'face', alt = 'SHEA, your coach', className = '' }: Props) {
  // The hoodie is nearly as black as the app, so the coach always stands on cream.
  return view === 'face'
    ? <img src={face} alt={alt} width={size} height={size} draggable={false} className={`shrink-0 select-none rounded-full bg-[#fef0e0] ${className}`} />
    : (
      <span className={`flex shrink-0 justify-center rounded-3xl bg-[#fef0e0] px-10 py-3 ${className}`}>
        <img src={full} alt={alt} width={Math.round(size * 405 / 780)} height={size} draggable={false} className="select-none" />
      </span>
    )
}
