import { COACH_PALETTE, COACH_PIXELS } from './coachSprite'

/** `face` for chat bubbles, `bust` for cards, `full` (no tile behind it) for the interview. */
export type CoachView = 'face' | 'bust' | 'full'

/** Square crops of the sprite, in sprite pixels. */
const CROP: Record<CoachView, { x: number; y: number; side: number }> = {
  face: { x: 15, y: 0, side: 48 },
  bust: { x: 14, y: 0, side: 70 },
  full: { x: -2, y: -1, side: 88 },
}

/** One path per color, made of horizontal runs, so the drawing is a few elements and not thousands. */
const PATHS = (() => {
  const paths: Record<string, string> = {}
  COACH_PIXELS.forEach((row, y) => {
    for (const run of row.matchAll(/([^.])\1*/g)) {
      paths[run[1]] = `${paths[run[1]] ?? ''}M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`
    }
  })
  return Object.entries(paths)
})()

type Props = {
  /** Rendered width and height in pixels. Sharpest at 48 (face), 140 (bust) and 264 or 352 (full). */
  size?: number
  view?: CoachView
  className?: string
}

/** The earlier pixel game character, kept so it can be switched back in CoachAvatar.tsx. SHEA, the coach: a pixel art character that works offline and stays crisp at any size. */
export function CoachAvatarPixel({ size = 48, view = size < 96 ? 'face' : 'bust', className = '' }: Props) {
  const { x, y, side } = CROP[view]
  return (
    <svg
      role="img"
      aria-label="SHEA, your coach"
      width={size}
      height={size}
      viewBox={`${x} ${y} ${side} ${side}`}
      shapeRendering="crispEdges"
      className={`shrink-0 ${view === 'full' ? '' : 'rounded-[20%] bg-zinc-700'} ${className}`}
    >
      {PATHS.map(([key, d]) => <path key={key} d={d} fill={COACH_PALETTE[key]} />)}
    </svg>
  )
}
