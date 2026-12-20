import { useId, useSyncExternalStore, type ReactNode } from 'react'

// Anatomical front and back figures. Paired muscles are drawn on the viewer's left and mirrored.
// Each shape has a fiber angle (degrees) used for the striation texture.
type Shape = { m: string; d: string; a: number }

function absBlock(y: number, h: number): string {
  return `M89 ${y + 2} Q89 ${y} 91 ${y} L97.5 ${y + 0.5} Q99 ${y + 0.5} 99 ${y + 2} L99 ${y + h - 1.5} Q99 ${y + h} 97.5 ${y + h} L90.5 ${y + h} Q89 ${y + h} 89 ${y + h - 2} Z`
}

const FRONT_SIDE: Shape[] = [
  { m: 'traps', a: 30, d: 'M92 50 C88 55 80 58 70 61 L93 61 Z' },
  { m: 'side_delts', a: 80, d: 'M67 60 C55 58 46 66 46 81 C47 86 50 89 53 87 C52 76 56 66 67 60 Z' },
  { m: 'front_delts', a: 70, d: 'M71 61 C61 59 54 66 53 76 C53 82 55 87 58 88 C62 83 65 75 70 68 C72 65 74 63 76 63 Z' },
  { m: 'chest', a: -15, d: 'M98.5 62 L76 63 C71 66 68 71 67 77 C77 73 88 71 98.5 72 Z' },
  { m: 'chest', a: 0, d: 'M98.5 73 C88 72 77 74 67 79 C66 88 70 96 78 100 C86 103 94 101 98.5 97 Z' },
  { m: 'biceps', a: 90, d: 'M55 90 C49 98 47 109 48 120 C51 126 57 126 60 120 C62 110 62 99 60 91 Z' },
  { m: 'forearms', a: 75, d: 'M48 127 C43 139 41 152 42 165 L47 171 C52 159 56 146 59 129 C56 125 51 125 48 127 Z' },
  { m: 'forearms', a: 70, d: 'M60 128 C62 140 60 153 54 168 L49 172 C53 158 56 144 57 130 Z' },
  { m: 'obliques', a: 60, d: 'M78 101 L72 104 L74 111 L80 108 Z' },
  { m: 'obliques', a: 60, d: 'M78 111 L72 114 L74 121 L81 117 Z' },
  { m: 'obliques', a: 60, d: 'M79 121 L74 124 L76 130 L82 126 Z' },
  { m: 'obliques', a: 55, d: 'M87 106 C84 112 82 122 80 130 C77 140 77 152 80 160 C82 164 85 167 88 168 C87 150 87 128 87.5 106 Z' },
  { m: 'abs', a: 90, d: absBlock(101, 14) },
  { m: 'abs', a: 90, d: absBlock(117, 14) },
  { m: 'abs', a: 90, d: absBlock(133, 14) },
  { m: 'abs', a: 90, d: 'M89 151 Q89 149 91 149 L97.5 149 Q99 149 99 151 L99 178 C95 174 91 168 89 160 Z' },
  { m: 'abductors', a: 80, d: 'M77 164 C72 170 70 180 71 192 C74 188 77 180 79 170 Z' },
  { m: 'quads', a: 80, d: 'M74 182 C68 200 68 224 73 245 C77 251 82 249 82 241 C80 222 80 200 78 182 Z' },
  { m: 'quads', a: 92, d: 'M81 176 C77 197 78 222 83 242 C87 245 92 240 92 231 C93 212 90 192 87 177 Z' },
  { m: 'quads', a: 60, d: 'M91 226 C95 232 96 241 94 251 C90 253 86 251 85 245 C88 239 90 233 91 226 Z' },
  { m: 'adductors', a: 105, d: 'M88 174 C92 176 97 178 99 182 L98 224 C94 215 91 202 89 188 Z' },
  { m: 'calves', a: 88, d: 'M79 262 C75 282 75 304 79 332 L84 332 C85 306 85 283 83 262 Z' },
  { m: 'calves', a: 95, d: 'M85 262 C92 272 94 290 90 312 L86 314 C88 294 88 277 85 262 Z' },
]
const FRONT_CENTER: Shape[] = []

const BACK_SIDE: Shape[] = [
  { m: 'side_delts', a: 80, d: 'M67 60 C55 58 46 66 46 81 C47 86 50 89 53 87 C52 76 56 66 67 60 Z' },
  { m: 'rear_delts', a: 20, d: 'M72 62 C62 59 54 65 53 76 C53 82 55 86 58 87 C63 84 67 77 72 71 C74 68 76 66 78 66 Z' },
  { m: 'upper_back', a: 15, d: 'M79 68 C72 73 68 80 68 87 C76 93 86 92 95 87 C91 79 86 72 79 68 Z' },
  { m: 'lats', a: 40, d: 'M66 88 C63 104 67 128 75 147 C81 155 87 158 92.5 158 L92.5 112 C87 103 79 95 66 88 Z' },
  { m: 'traps', a: 25, d: 'M100 44 L93 46 C89 52 81 58 69 62 L100 73 Z' },
  { m: 'traps', a: -40, d: 'M100 74 L77 66 C84 80 92 96 100 113 Z' },
  { m: 'lower_back', a: 90, d: 'M99 124 L93 124 C90 138 90 153 92 166 L99 168 Z' },
  { m: 'triceps', a: 90, d: 'M55 89 C49 98 47 110 49 121 C52 126 56 126 58 122 C58 108 58 97 58 89 Z' },
  { m: 'triceps', a: 85, d: 'M59 87 C63 97 63 110 61 121 L58 124 C59 110 59 98 57 89 Z' },
  { m: 'forearms', a: 75, d: 'M48 127 C43 139 41 152 42 165 L47 171 C52 159 56 146 59 129 C56 125 51 125 48 127 Z' },
  { m: 'forearms', a: 70, d: 'M60 128 C62 140 60 153 54 168 L49 172 C53 158 56 144 57 130 Z' },
  { m: 'glutes', a: 30, d: 'M79 160 C73 164 71 172 72 180 L85 171 C85 166 83 162 79 160 Z' },
  { m: 'glutes', a: 35, d: 'M99 168 C90 166 80 170 74 181 C70 193 74 205 82 209 C90 211 96 207 99 201 Z' },
  { m: 'hamstrings', a: 85, d: 'M76 211 C72 228 72 244 78 258 L86 258 C86 240 85 223 82 211 Z' },
  { m: 'hamstrings', a: 95, d: 'M84 211 C88 228 90 244 88 258 L95 258 C98 240 98 223 97 209 Z' },
  { m: 'calves', a: 80, d: 'M78 262 C72 274 72 290 77 304 C82 305 86 297 87 283 C87 273 84 265 78 262 Z' },
  { m: 'calves', a: 100, d: 'M88 262 C94 268 97 284 93 304 C90 306 88 303 88 299 C88 286 88 273 88 262 Z' },
  { m: 'calves', a: 90, d: 'M78 306 C80 318 82 326 84 332 L88 332 C90 322 92 314 92 306 C88 309 82 309 78 306 Z' },
]
const BACK_CENTER: Shape[] = []

const SKIN = '#27272a'

function Silhouette() {
  return (
    <g fill={SKIN}>
      <ellipse cx="100" cy="27" rx="14" ry="17" />
      <path d="M91 40 L109 40 L111 56 L89 56 Z" />
      <path d="M100 50 C84 51 64 53 54 60 C43 68 43 92 45 110 C41 138 37 160 39 182 C37 190 38 196 42 199 C47 201 51 196 51 188 L50 182
        C58 160 62 140 63 114 L68 98 C70 122 72 146 71 166 C66 198 66 236 72 260 C68 284 70 310 74 334 C71 342 72 348 76 350 L91 350
        C94 346 93 340 91 334 C95 304 95 280 94 260 C98 236 100 210 100 192
        C100 210 102 236 106 260 C105 280 105 304 109 334 C107 340 106 346 109 350 L124 350 C128 348 129 342 126 334
        C130 310 132 284 128 260 C134 236 134 198 129 166 C128 146 130 122 132 98 L137 114 C138 140 142 160 150 182 L149 188
        C149 196 153 201 158 199 C162 196 163 190 161 182 C163 160 159 138 155 110 C157 92 157 68 146 60 C136 53 116 51 100 50 Z" />
    </g>
  )
}

/** Heat colour for a level 1..4 (0 = cool, no overlay). */
export const HEAT = ['#52525b', '#facc15', '#fb923c', '#ef4444', '#dc2626']
const COOL_FILL = '#4b4b53'

const reduceMotionQuery = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
function useReducedMotion() {
  return useSyncExternalStore(
    (cb) => { reduceMotionQuery?.addEventListener('change', cb); return () => reduceMotionQuery?.removeEventListener('change', cb) },
    () => reduceMotionQuery?.matches ?? false,
    () => false,
  )
}

export function BodyFigure({ side, level, selected, onSelect, label, compact = false }: {
  side: 'front' | 'back'
  /** heat level 0..4 per muscle */
  level: (muscle: string) => number
  selected: string | null
  onSelect: (muscle: string) => void
  label: string
  compact?: boolean
}) {
  const uid = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  const animate = !compact && !reduce
  const sideShapes = side === 'front' ? FRONT_SIDE : BACK_SIDE
  const center = side === 'front' ? FRONT_CENTER : BACK_CENTER
  const angles = [...new Set([...sideShapes, ...center].map((s) => s.a))]
  const fib = (a: number) => `${uid}f${String(a).replace('-', 'm')}`

  const layer = (shapes: Shape[], key: string, render: (s: Shape, k: string) => ReactNode) => (
    <>
      <g>{shapes.map((s, i) => render(s, `${key}l${i}`))}</g>
      <g transform="translate(200 0) scale(-1 1)">{shapes.map((s, i) => render(s, `${key}r${i}`))}</g>
    </>
  )
  const base = (s: Shape, k: string) => (
    <path key={k} d={s.d} fill={COOL_FILL} />
  )
  const heat = (lvl: number) => (s: Shape, k: string) => level(s.m) === lvl
    ? <path key={k} d={s.d} fill={HEAT[lvl]} /> : null
  const texture = (s: Shape, k: string) => (
    <g key={k}>
      <path d={s.d} fill={`url(#${fib(s.a)})`} />
      <path d={s.d} fill={`url(#${uid}shade)`} />
      <path d={s.d} fill="transparent" stroke={selected === s.m ? '#fafafa' : '#0b0b0d'}
        strokeWidth={selected === s.m ? 1.6 : 0.7} strokeLinejoin="round"
        className={compact ? '' : 'cursor-pointer'} onClick={compact ? undefined : () => onSelect(s.m)} />
    </g>
  )

  return (
    <figure className="flex flex-col items-center">
      <svg viewBox="34 6 132 348" className={`h-auto w-full ${compact ? '' : 'max-h-80'}`} role="img" aria-label={label}>
        <defs>
          {angles.map((a) => (
            <pattern key={a} id={fib(a)} width="2.2" height="6" patternUnits="userSpaceOnUse" patternTransform={`rotate(${a - 90})`}>
              <path d="M0 0V6" stroke="#000" strokeOpacity="0.32" strokeWidth="0.55" />
              <path d="M1.1 0V2.5M1.1 3.5V6" stroke="#fff" strokeOpacity="0.07" strokeWidth="0.4" />
            </pattern>
          ))}
          <radialGradient id={`${uid}shade`} cx="40%" cy="35%" r="75%">
            <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
            <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="0.4" />
          </radialGradient>
          {[1, 2, 3, 4].map((lvl) => (
            <filter key={lvl} id={`${uid}heat${lvl}`} x="-30%" y="-30%" width="160%" height="160%">
              <feTurbulence type="fractalNoise" baseFrequency={`0.03 ${0.07 + lvl * 0.01}`} numOctaves={2} seed={lvl} result="noise">
                {animate && <animate attributeName="baseFrequency" dur={`${4.4 - lvl * 0.6}s`} repeatCount="indefinite"
                  values={`0.03 ${0.07 + lvl * 0.01};0.035 ${0.1 + lvl * 0.01};0.03 ${0.07 + lvl * 0.01}`} />}
              </feTurbulence>
              <feDisplacementMap in="SourceGraphic" in2="noise" scale={compact ? 0 : 2 + lvl * 1.6} xChannelSelector="R" yChannelSelector="G" result="wave" />
              <feGaussianBlur in="wave" stdDeviation={compact ? 1.5 : 2 + lvl * 1.3} result="glow" />
              <feMerge><feMergeNode in="glow" /><feMergeNode in="wave" /></feMerge>
            </filter>
          ))}
        </defs>
        <Silhouette />
        {layer(sideShapes, 'b', base)}
        {center.map((s, i) => base(s, `bc${i}`))}
        {[1, 2, 3, 4].map((lvl) => (
          <g key={lvl} filter={`url(#${uid}heat${lvl})`} opacity={0.72 + lvl * 0.06}>
            {animate && <animate attributeName="opacity" dur={`${2.6 - lvl * 0.3}s`} repeatCount="indefinite"
              values={`${0.6 + lvl * 0.06};${0.85 + lvl * 0.03};${0.6 + lvl * 0.06}`} />}
            {layer(sideShapes, `h${lvl}`, heat(lvl))}
            {center.map((s, i) => heat(lvl)(s, `hc${lvl}${i}`))}
          </g>
        ))}
        {layer(sideShapes, 't', texture)}
        {center.map((s, i) => texture(s, `tc${i}`))}
      </svg>
      {!compact && <figcaption className="mt-1 text-xs uppercase tracking-wide text-zinc-500">{side}</figcaption>}
    </figure>
  )
}
