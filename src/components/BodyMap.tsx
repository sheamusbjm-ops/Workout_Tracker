import type { ReactNode } from 'react'

// Stylised front and back figures. Paired muscles are drawn on the left half and mirrored.
type Shape = { m: string; d: string }

const FRONT_SIDE: Shape[] = [
  { m: 'side_delts', d: 'M58 62 C48 64 44 74 45 88 C50 86 54 80 57 74 Z' },
  { m: 'front_delts', d: 'M74 60 C64 58 57 64 57 74 C55 82 52 86 50 90 C58 90 66 84 72 76 Z' },
  { m: 'chest', d: 'M98 64 L76 62 C72 70 70 82 74 94 C82 100 92 101 98 98 Z' },
  { m: 'biceps', d: 'M50 94 C44 104 43 120 46 132 C52 134 58 130 60 122 C62 110 60 98 57 92 Z' },
  { m: 'forearms', d: 'M45 138 C40 152 38 166 40 180 L48 181 C54 168 58 152 59 138 C54 136 49 136 45 138 Z' },
  { m: 'obliques', d: 'M86 104 L75 99 C71 116 72 138 78 160 L87 162 C86 142 86 122 86 104 Z' },
  { m: 'abductors', d: 'M76 166 C70 172 68 184 70 196 C74 192 78 182 79 172 Z' },
  { m: 'quads', d: 'M80 168 C74 184 70 210 74 240 C78 252 90 254 94 246 C98 226 98 204 96 186 C92 178 86 172 80 168 Z' },
  { m: 'adductors', d: 'M97 180 C99 182 99 184 99 186 L98 226 C94 214 92 200 92 190 Z' },
  { m: 'calves', d: 'M78 262 C72 276 72 300 78 320 L88 320 C92 300 92 278 88 262 C85 258 81 258 78 262 Z' },
]
const FRONT_CENTER: Shape[] = [
  { m: 'traps', d: 'M90 48 L110 48 L126 60 L74 60 Z' },
  { m: 'abs', d: 'M89 102 C89 100 111 100 111 102 L111 158 C111 166 89 166 89 158 Z' },
]
const BACK_SIDE: Shape[] = [
  { m: 'side_delts', d: 'M58 62 C48 64 44 74 45 88 C50 86 54 80 57 74 Z' },
  { m: 'rear_delts', d: 'M76 62 C66 58 58 64 57 74 C55 82 52 86 50 90 C60 90 68 84 74 74 Z' },
  { m: 'upper_back', d: 'M97 70 L78 68 C76 78 78 88 82 96 L97 100 Z' },
  { m: 'lats', d: 'M80 98 C74 104 72 118 76 136 C82 144 88 148 94 150 L96 110 Z' },
  { m: 'triceps', d: 'M50 94 C44 104 43 120 46 132 C52 134 58 130 60 122 C62 110 60 98 57 92 Z' },
  { m: 'forearms', d: 'M45 138 C40 152 38 166 40 180 L48 181 C54 168 58 152 59 138 C54 136 49 136 45 138 Z' },
  { m: 'glutes', d: 'M98 166 L80 164 C72 174 70 190 76 200 C84 206 94 204 98 198 Z' },
  { m: 'hamstrings', d: 'M76 206 C72 222 72 240 78 254 L95 254 C98 238 98 220 97 206 C90 210 82 210 76 206 Z' },
  { m: 'calves', d: 'M78 262 C70 276 70 300 78 320 L90 320 C94 300 94 278 88 262 C85 258 81 258 78 262 Z' },
]
const BACK_CENTER: Shape[] = [
  { m: 'traps', d: 'M100 46 L122 62 L100 104 L78 62 Z' },
  { m: 'lower_back', d: 'M91 130 C91 126 109 126 109 130 L109 158 C109 162 91 162 91 158 Z' },
]

function Silhouette() {
  return (
    <g className="fill-zinc-900">
      <circle cx="100" cy="28" r="15" />
      <rect x="93" y="40" width="14" height="12" rx="3" />
      <path d="M100 52 C84 52 64 54 54 62 C42 70 42 96 44 112 C40 140 36 162 38 184 L50 184 C58 160 62 140 62 112 L68 96
        C70 120 72 144 72 166 C66 196 66 236 72 260 C68 284 70 306 76 330 L92 330 C96 300 96 280 94 260 C98 236 100 210 100 190
        C100 210 102 236 106 260 C104 280 104 300 108 330 L124 330 C130 306 132 284 128 260 C134 236 134 196 128 166
        C128 144 130 120 132 96 L138 112 C138 140 142 160 150 184 L162 184 C164 162 160 140 156 112 C158 96 158 70 146 62
        C136 54 116 52 100 52 Z" />
    </g>
  )
}

export function BodyFigure({ side, fill, selected, onSelect, label }: {
  side: 'front' | 'back'
  fill: (muscle: string) => string
  selected: string | null
  onSelect: (muscle: string) => void
  label: string
}) {
  const sideShapes = side === 'front' ? FRONT_SIDE : BACK_SIDE
  const center = side === 'front' ? FRONT_CENTER : BACK_CENTER
  const shape = (s: Shape, key: string): ReactNode => (
    <path key={key} d={s.d} fill={fill(s.m)}
      stroke={selected === s.m ? '#fafafa' : '#09090b'} strokeWidth={selected === s.m ? 2 : 1.2} strokeLinejoin="round"
      className="cursor-pointer transition-[fill] duration-300" onClick={() => onSelect(s.m)} />
  )
  return (
    <figure className="flex flex-col items-center">
      <svg viewBox="30 8 140 328" className="h-auto max-h-72 w-full" role="img" aria-label={label}>
        <Silhouette />
        <g>{sideShapes.map((s, i) => shape(s, `l${i}`))}</g>
        <g transform="translate(200 0) scale(-1 1)">{sideShapes.map((s, i) => shape(s, `r${i}`))}</g>
        <g>{center.map((s, i) => shape(s, `c${i}`))}</g>
      </svg>
      <figcaption className="mt-1 text-xs uppercase tracking-wide text-zinc-500">{side}</figcaption>
    </figure>
  )
}

/** Muscles shown on each figure (for the accessible button list). */
export const FIGURE_MUSCLES = {
  front: [...new Set([...FRONT_SIDE, ...FRONT_CENTER].map((s) => s.m))],
  back: [...new Set([...BACK_SIDE, ...BACK_CENTER].map((s) => s.m))],
}
