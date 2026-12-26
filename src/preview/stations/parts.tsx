import { Fragment, useSyncExternalStore } from 'react'
import { QuietButton, Section } from '../../components/kit'
import { plural } from '../../format'
import { dayLabel, dayToDate } from '../../logic/day'
import { dailyStreak, dayStatuses, type Rung, type Station, type StationId, type TierId } from '../../logic/stations'
import benchPress from './art/bench-press.png'
import bronze from './art/bronze.png'
import diamond from './art/diamond.png'
import dumbbellRack from './art/dumbbell-rack.png'
import emerald from './art/emerald.png'
import gold from './art/gold.png'
import pullUpBar from './art/pull-up-bar.png'
import silver from './art/silver.png'
import squatRack from './art/squat-rack.png'
import { SCENARIOS, WORKOUTS, type WorkoutKind } from './fixtures'
import { gymMusic } from './gymMusic'
import { MedalReveal } from './MedalReveal'
import { awardText, lastDays, preview, useStations } from './store'

// ChatGPT's Station art 01. The names beside the pictures say what they are, so the pictures stay silent.
const ART: Record<StationId, string> = { 'squat-rack': squatRack, 'bench-press': benchPress, 'pull-up-bar': pullUpBar, dumbbells: dumbbellRack }
const MEDALS: Record<TierId, string> = { bronze, silver, gold, diamond, emerald }
/** 144 x 104 pixels at scale 1. */
export function StationArt({ id, scale }: { id: StationId; scale: number }) {
  return <img src={ART[id]} alt="" width={144 * scale} height={104 * scale} className="shrink-0 select-none [image-rendering:pixelated]" />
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
export function DayStrip() {
  const { record, today } = useStations()
  const days = dayStatuses(record), streak = dailyStreak(days, today), now = days.get(today)
  return (
    <Section title="Daily logging streak" aside={plural(streak, 'day')}>
      <ol className="grid grid-cols-7 text-center text-xs text-dim">
        {lastDays(today, 7).map((d) => {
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
        {now === 'rest' ? <QuietButton className="shrink-0" onClick={() => preview.undoRest(today)}>Undo</QuietButton>
          : !now && <QuietButton className="shrink-0" onClick={preview.rest}>Log rest day</QuietButton>}
      </div>
    </Section>
  )
}

const icon = { viewBox: '0 0 24 24', className: 'h-5 w-5', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const Dumbbell = () => <svg {...icon}><path d="M9 12h6M6 7v10M9 7v10M15 7v10M18 7v10M3.5 10v4M20.5 10v4" /></svg>
const Moon = () => <svg {...icon}><path d="M19 14.5A7.5 7.5 0 1 1 9.5 5a6 6 0 0 0 9.5 9.5z" /></svg>

/** What the last workout or day brought: medals one by one in a window, PRs and first tries as a line. */
export function News() {
  const { news } = useStations()
  const medals = news.filter((a) => a.kind === 'medal'), rest = news.filter((a) => a.kind !== 'medal')
  return <>
    <p role="status" className={rest.length ? 'border-b border-line py-3' : ''}>{rest.map(awardText).join('. ')}</p>
    {medals[0] && <MedalReveal medal={medals[0]} more={medals.length > 1} onNext={preview.seen} />}
  </>
}

export function MusicSwitch() {
  const state = useSyncExternalStore(gymMusic.subscribe, gymMusic.get)
  const on = state === 'on'
  return (
    <div className="mt-9 flex min-h-13 items-center justify-between gap-4 border-y border-line py-2">
      <span id="gym-music"><span className="block">Gym music</span>
        <span className="block text-sm text-dim">{state === 'empty' ? 'No track yet' : on ? 'Plays only in My Gym' : 'Off until you turn it on'}</span></span>
      <button type="button" role="switch" aria-checked={on} aria-labelledby="gym-music" disabled={state === 'empty'} onClick={() => (on ? gymMusic.stop() : void gymMusic.start())}
        className="flex min-h-11 min-w-14 items-center justify-end disabled:opacity-40">
        <span aria-hidden className={`flex h-7 w-12 items-center rounded-full p-1 ${on ? 'justify-end bg-accent' : 'bg-control'}`}><span className={`h-5 w-5 rounded-full ${on ? 'bg-on-accent' : 'bg-dim'}`} /></span>
      </button>
    </div>
  )
}

/** Only for trying the preview out. None of this would be in the app. */
export function PreviewControls() {
  const { scenario, today, record } = useStations()
  const finish = (kind: WorkoutKind) => <QuietButton key={kind} onClick={() => preview.finish(kind)}>{WORKOUTS[kind].name}</QuietButton>
  return (
    <details className="mt-9 rounded-2xl border border-line p-4">
      <summary className="min-h-11 cursor-pointer content-center font-semibold">Preview controls</summary>
      <p className="text-sm text-dim">Made-up data. Every number is a sample until the boss picks the real ones. Reloading starts over.</p>
      <p className="mt-3 text-sm">Preview date: {fullDate(today)}</p>
      <h3 className="mt-4 mb-2 text-sm text-dim">Start from</h3>
      <div className="flex flex-wrap gap-2">
        {SCENARIOS.map((s) => <QuietButton key={s.id} aria-pressed={s.id === scenario} className={s.id === scenario ? 'outline-2 outline-soft' : ''} onClick={() => preview.scenario(s.id)}>{s.name}</QuietButton>)}
      </div>
      <h3 className="mt-4 mb-2 text-sm text-dim">Finish a workout today</h3>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(WORKOUTS) as WorkoutKind[]).map(finish)}
        <QuietButton onClick={() => preview.finish('push', true)}>Push with a PR</QuietButton>
      </div>
      <h3 className="mt-4 mb-2 text-sm text-dim">Move the clock or undo</h3>
      <div className="flex flex-wrap gap-2">
        <QuietButton onClick={() => preview.skip(1)}>Next day</QuietButton>
        <QuietButton onClick={() => preview.skip(30)}>30 days later</QuietButton>
        <QuietButton disabled={record.sessions.length === 0} onClick={preview.deleteLast}>Delete last workout</QuietButton>
      </div>
    </details>
  )
}
