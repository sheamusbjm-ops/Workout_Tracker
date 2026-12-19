import type { ReactNode } from 'react'
import { exerciseIcon, type IconKey } from '../logic/exerciseIcon'

const head = (x: number, y: number) => <circle cx={x} cy={y} r={1.9} />

/** Line drawings, 24×24, stroked in currentColor. */
const ICONS: Record<IconKey, ReactNode> = {
  pulldown: <>
    {head(12, 10.5)}<path d="M12 12.5v5.5M8.5 18h7M10 13.5 7 6M14 13.5 17 6M10 13.5h4M4.5 6h15M12 6V2" />
  </>,
  raise: <>
    {head(12, 5)}<path d="M12 7v8M12 15l-3 6M12 15l3 6M12 9H4M12 9h8M3.5 7.5v3M20.5 7.5v3" />
  </>,
  fly: <>
    {head(12, 9)}<path d="M12 11v7M9 18h6M12 12.5C7 12.5 4 11 6 5M12 12.5c5 0 8-1.5 6-7.5M6 5h2M16 5h2" />
  </>,
  incline: <>
    {head(6.5, 9.5)}<path d="M5 13.5 13 19h7M8 12.5l4 3M10.5 14V6M6 6h9M6 4.5v3M15 4.5v3M13 19v2.5M19 19v2.5" />
  </>,
  press: <>
    {head(12, 9)}<path d="M12 11v6M12 17l-3 4M12 17l3 4M12 12l-5-2V4.5M12 12l5-2V4.5M3.5 4.5h17M5 3v3M19 3v3" />
  </>,
  triceps: <>
    {head(8, 4)}<path d="M8 6v9M8 15l-2 6M8 15l2 6M8 7.5l1.5 5.5 5 3.5M14.5 16.5V3M13 3h3M17.5 9v4M16.2 11.7l1.3 1.3 1.3-1.3" />
  </>,
  squat: <>
    {head(9, 4.5)}<path d="M10 6.5 13.5 13M13.5 13 7 14.5M7 14.5 8 20.5M8 20.5H5M12.5 3.5l4 8.5M10.5 8l-3 2.5" />
  </>,
  curl: <>
    {head(9, 3.5)}<path d="M9 5.5v10M9 15.5l-2 6M9 15.5l2 6M9 7l1 5.5 5.5-4M14.5 6.5l2 4" />
  </>,
  shrug: <>
    {head(12, 7)}<path d="M8 10h8M12 10v7M8 10v7M16 10v7M6.5 17.5h3M14.5 17.5h3M5 8V3M3.5 4.5 5 3l1.5 1.5M19 8V3M17.5 4.5 19 3l1.5 1.5" />
  </>,
  crunch: <>
    {head(7.5, 9)}<path d="M9.5 10.5C13 10.5 14 13 14 17M14 17h5.5M19.5 17v4M9.5 12.5 12 14M7 21h13" />
  </>,
  row: <>
    {head(6, 6)}<path d="M6 8v8M6 16h11M17 16v-2.5M6 10l5 2h2M13 12h8M19 9.5 21 12l-2 2.5M18.5 11v8" />
  </>,
  legcurl: <>
    {head(4, 11)}<path d="M6 12h9M15 12l4-5.5M3 15h16M9 12v3" /><circle cx={19.5} cy={5} r={1.4} />
  </>,
  legext: <>
    {head(7, 4.5)}<path d="M7 6.5 8 13M8 13h6M14 13l5.5-4M8 9l3.5 2M6 16h10M8 16v5M15 16v5" /><circle cx={20.5} cy={8} r={1.4} />
  </>,
  hinge: <>
    {head(4.8, 9)}<path d="M7 10h8.5M15.5 10l-.5 5.5.5 5.5M8.5 10v5.5M4 18h9" /><circle cx={8.5} cy={18} r={2.3} />
  </>,
}

export function ExerciseIcon({ name, className = 'h-7 w-7' }: { name: string; className?: string }) {
  const key = exerciseIcon(name)
  if (!key) return null
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 text-zinc-300 ${className}`} fill="none" stroke="currentColor"
      strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICONS[key]}
    </svg>
  )
}

