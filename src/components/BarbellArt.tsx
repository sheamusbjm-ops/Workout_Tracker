/** The loaded barbell behind the unit switch in Settings. Drawn by ChatGPT; the third plate takes the theme's color. */
const PLATES = [{ x: 9, r: 45 }, { x: -6, r: 45 }, { x: -21, r: 43, colored: true }, { x: -35, r: 32 }]

export function BarbellArt({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 150 100" className={className} aria-hidden>
      <defs>
        <linearGradient id="bar-rim" x2=".3" y2="1"><stop stopColor="#99999e" /><stop offset=".28" stopColor="#414148" /><stop offset=".7" stopColor="#141417" /><stop offset="1" stopColor="#56565b" /></linearGradient>
        <linearGradient id="bar-steel" x2="0" y2="1"><stop stopColor="#777782" /><stop offset=".3" stopColor="#e4e4e6" /><stop offset=".45" stopColor="#86868c" /><stop offset="1" stopColor="#29292b" /></linearGradient>
        <linearGradient id="bar-shade" x2="0" y2="1"><stop stopColor="#fff" stopOpacity=".3" /><stop offset=".45" stopColor="#000" stopOpacity=".1" /><stop offset="1" stopColor="#000" stopOpacity=".62" /></linearGradient>
      </defs>
      <g transform="translate(87 50) rotate(-24)">
        <path fill="url(#bar-steel)" d="M0 -5H94V5H0z" />
        {PLATES.map(({ x, r, colored }) => {
          const outside = <><rect x="-1" y={-r} width="13" height={2 * r} /><ellipse cx="12" rx={r * 0.38} ry={r} /><ellipse rx={r * 0.38} ry={r} /></>
          return (
            <g key={x} transform={`translate(${x} 0)`}>
              {colored && <g className="fill-accent">{outside}</g>}
              <g fill={colored ? 'url(#bar-shade)' : 'url(#bar-rim)'}>{outside}</g>
              {colored && <ellipse rx={r * 0.34} ry={r - 3} className="fill-accent" />}
              <ellipse rx={r * 0.34} ry={r - 3} fill={colored ? '#000' : '#141417'} fillOpacity={colored ? 0.35 : 1} />
              <ellipse rx={r * 0.28} ry={r - 8} fill="url(#bar-rim)" />
              <ellipse rx={r * 0.24} ry={r - 10} fill="#1d1d21" />
              <ellipse rx="5" ry="12" fill="#48484e" />
            </g>
          )
        })}
        <rect x="-84" y="-8" width="49" height="16" fill="url(#bar-steel)" />
        <ellipse cx="-84" rx="3" ry="8" fill="#7c7c83" />
        <ellipse cx="-84" rx="2" ry="6" fill="#252529" />
      </g>
    </svg>
  )
}
