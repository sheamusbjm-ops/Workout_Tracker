import { Fragment } from 'react'
import { QuietButton, Section } from '../components/kit'
import { plural } from '../format'
import { addDays, dayLabel, dayToDate } from '../logic/day'
import { dailyStreak, type Rung, type Station, type StationId, type TierId } from '../logic/stations'
import benchPress from './art/bench-press.png'
import bronze from './art/bronze.png'
import diamond from './art/diamond.png'
import dumbbellRack from './art/dumbbell-rack.png'
import emerald from './art/emerald.png'
import gold from './art/gold.png'
import pullUpBar from './art/pull-up-bar.png'
import silver from './art/silver.png'
import squatRack from './art/squat-rack.png'
import { SharpArt } from './SharpArt'

// ChatGPT's Gym world 01 and 02. The names beside the pictures say what they are, so the pictures stay silent.
export const ART: Record<StationId, string> = { 'squat-rack': squatRack, 'bench-press': benchPress, 'pull-up-bar': pullUpBar, dumbbells: dumbbellRack }
const MEDALS: Record<TierId, string> = { bronze, silver, gold, diamond, emerald }
/** 144 x 104 points at scale 1. Level 1 is bare steel, 2 red, 3 gold. */
export function StationArt({ id, level, scale }: { id: StationId; level: number; scale: number }) {
  return <SharpArt src={ART[id]} level={level} scale={scale} w={144 * scale} h={104 * scale} />
}
/** Always next to the tier's name. */
export function Medal({ tier, earned, scale = 1 }: { tier: TierId; earned: boolean; scale?: number }) {
  return <img src={MEDALS[tier]} alt="" width={36 * scale} height={40 * scale} className={`shrink-0 select-none [image-rendering:pixelated] ${earned ? '' : 'opacity-40 grayscale'}`} />
}

export const fullDate = (day: string) => dayToDate(day).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

/** What is still missing for a tier, in words. */
export function stillNeeds(rung: Rung, at: Station): string {
  const days = rung.days - rung.haveDays, wait = rung.elapsed - rung.haveElapsed
  if (!rung.opensOn) return `Your first ${at.day} earns it`
  const time = `${wait.toLocaleString()} calendar ${wait === 1 ? 'day' : 'days'} to go`
  if (days > 0) return wait > 0 ? `${plural(days, `more ${at.day}`)}, and ${time}` : `${plural(days, `more ${at.day}`)}`
  return `Training done, ${time}`
}

/** Both conditions of a tier, each with its own bar. */
export function Conditions({ rung, at }: { rung: Rung; at: Station }) {
  const rows = [
    { name: `${at.day[0].toUpperCase()}${at.day.slice(1)}s`, have: rung.haveDays, need: rung.days },
    // Bronze has no waiting time.
    ...(rung.elapsed > 0 ? [{ name: `Calendar days since your first`, have: rung.haveElapsed, need: rung.elapsed }] : []),
  ]
  return (
    <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 text-sm">
      {rows.map((r) => (
        <Fragment key={r.name}>
          <dt className="text-dim">{r.name}</dt>
          <dd className="text-right tabular-nums">{r.have.toLocaleString()} of {r.need.toLocaleString()}</dd>
          <dd aria-hidden className="col-span-2 mt-1 mb-2.5 h-1.5 overflow-hidden rounded-full bg-control"><span className="block h-full rounded-full bg-mark" style={{ width: `${(r.have / r.need) * 100}%` }} /></dd>
        </Fragment>
      ))}
    </dl>
  )
}

const SAY = { trained: 'trained', rest: 'rest day' }
/** The last seven days, and the one-tap rest day. */
export function DayStrip({ days, today, onRest, onUndo }: { days: ReadonlyMap<string, 'trained' | 'rest'>; today: string; onRest: () => void; onUndo: () => void }) {
  const streak = dailyStreak(days, today), now = days.get(today)
  return (
    <Section title="Daily logging streak" aside={plural(streak, 'day')}>
      <ol className="grid grid-cols-7 text-center text-xs text-dim">
        {Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => {
          const what = days.get(d), date = dayToDate(d), isToday = d === today
          return (
            <li key={d} aria-label={`${dayLabel(d, today)}: ${what ? SAY[what] : isToday ? 'nothing logged yet' : 'nothing logged'}`} className="flex flex-col items-center gap-1.5">
              <span aria-hidden className={`flex h-9 w-9 items-center justify-center rounded-full ${what === 'trained' ? 'bg-accent text-on-accent' : what === 'rest' ? 'bg-control text-soft' : ''} ${!isToday ? '' : what ? 'outline-2 outline-offset-2 outline-soft' : 'border-2 border-dashed border-dim'}`}>
                {what === 'trained' ? <Dumbbell /> : what === 'rest' ? <Moon /> : null}
              </span>
              <span aria-hidden className={isToday ? 'font-bold text-soft' : ''}>{isToday ? 'Today' : date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
            </li>
          )
        })}
      </ol>
      <div className="mt-4 flex min-h-11 items-center justify-between gap-4">
        <p role="status" className="text-sm text-dim">
          {now === 'trained' ? 'You trained today.' : now === 'rest' ? 'Rest day logged. Training later today replaces it.' : 'Train or log a rest day to keep it going.'}
        </p>
        {now === 'rest' ? <QuietButton className="shrink-0" onClick={onUndo}>Undo</QuietButton>
          : !now && <QuietButton className="shrink-0" onClick={onRest}>Log rest day</QuietButton>}
      </div>
    </Section>
  )
}

const icon = { viewBox: '0 0 24 24', className: 'h-5 w-5', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const Dumbbell = () => <svg {...icon}><path d="M9 12h6M6 7v10M9 7v10M15 7v10M18 7v10M3.5 10v4M20.5 10v4" /></svg>
const Moon = () => <svg {...icon}><path d="M19 14.5A7.5 7.5 0 1 1 9.5 5a6 6 0 0 0 9.5 9.5z" /></svg>
