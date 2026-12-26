import { Section } from '../../components/kit'
import { progressAt, STATION_RULES, STATIONS } from '../../logic/stations'
import { DayStrip, Medal, MusicSwitch, News, PreviewControls, StationArt } from './parts'
import { useStations } from './store'

/** Everything the stations preview adds to the My Gym page. */
export function StationsPanel() {
  const { record, today } = useStations()
  const all = STATIONS.map((s) => progressAt(record, s, today))
  return <>
    <News />
    <DayStrip />
    <Section title="Stations" aside={`${all.reduce((n, p) => n + p.rungs.filter((r) => r.earnedOn).length, 0)} of ${STATIONS.length * STATION_RULES.tiers.length} medals`}>
      <ul className="grid grid-cols-2 gap-2.5">
        {all.map(({ station: s, top, next }) => (
          <li key={s.id}>
            <a href={`#/gym/station/${s.id}`} className="flex h-full flex-col overflow-hidden rounded-2xl bg-raised active:brightness-125">
              <span className="flex justify-center bg-hero px-2 py-3"><StationArt id={s.id} scale={0.75} /></span>
              <span className="flex flex-1 flex-col p-3">
                <span className="font-semibold leading-snug">{s.name}</span>
                <span className="text-sm text-dim">{s.trains}</span>
                <span className="mt-auto flex min-h-10 items-center gap-2 pt-2 text-sm">{top ? <><Medal tier={top.id} earned />{top.name}</> : <span className="text-dim">No medal yet</span>}</span>
                {next ? <span className="mt-2 text-xs"><span className="block text-dim">Next: {next.name}</span><Meter name="training days" have={next.haveDays} need={next.days} />
                  {next.elapsed > 0 && <Meter name="calendar days" have={next.haveElapsed} need={next.elapsed} />}</span>
                  : <span className="mt-2 text-xs text-dim">Every medal earned</span>}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </Section>
    <MusicSwitch />
    <PreviewControls />
  </>
}

/** One of the two conditions on a card. */
function Meter({ name, have, need }: { name: string; have: number; need: number }) {
  return (
    <span className="mt-1.5 block">
      <span className="flex flex-wrap justify-between gap-x-2 tabular-nums"><span>{have.toLocaleString()} of {need.toLocaleString()}</span><span className="text-dim">{name}</span></span>
      <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-control"><span className="block h-full rounded-full bg-mark" style={{ width: `${(have / need) * 100}%` }} /></span>
    </span>
  )
}
