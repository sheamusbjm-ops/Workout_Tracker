import { useState } from 'react'
import { GymHeader } from '../../components/GymRoom'
import { Row, Rows, Screen, Section, Title } from '../../components/kit'
import { plural } from '../../format'
import { progressAt, station, STATION_RULES, type Award, type TierId } from '../../logic/stations'
import { Conditions, fullDate, Medal, News, PreviewControls, StationArt, stillNeeds } from './parts'
import { useStations } from './store'

/** One station: the next medal, the whole ladder, and the PRs and first tries that never decide a medal. */
export function StationPage({ id }: { id: string | undefined }) {
  const { record, today, scenario } = useStations()
  const at = station(id)
  const [picked, setPicked] = useState<{ tier: TierId; during: string } | null>(null)
  if (!at) return <Screen><GymHeader back="#/gym" backLabel="Back to My Gym" coins={undefined} /><p className="pt-6">There’s nothing to see here yet.</p></Screen>
  const { days, firstDay, rungs, next, prs, tries } = progressAt(record, at, today)
  // The next medal is open first. Picking another one lasts until the next medal changes.
  const during = `${scenario} ${at.id} ${next?.id}`
  const shown = rungs.find((r) => picked?.during === during && r.id === picked.tier) ?? next ?? rungs.at(-1)!
  return (
    <Screen>
      <GymHeader back="#/gym" backLabel="Back to My Gym" coins={undefined} />
      <div className="flex justify-center pt-4"><StationArt id={at.id} scale={2} /></div>
      <Title note={firstDay ? `${plural(days, at.day)} since ${fullDate(firstDay)}` : `${at.trains}. No ${at.day}s yet.`}>{at.name}</Title>
      <News />

      <Section title="Medals" aside={`${rungs.filter((r) => r.earnedOn).length} of ${rungs.length}`}>
        <div role="group" aria-label="Medals of this station" className="grid grid-cols-5">
          {rungs.map((r) => (
            <button key={r.id} type="button" aria-pressed={r === shown} onClick={() => setPicked({ tier: r.id, during })}
              className={`flex flex-col items-center gap-2 border-b-2 py-3 text-xs ${r === shown ? 'border-mark font-semibold' : 'border-transparent text-dim'}`}>
              <Medal tier={r.id} earned={r.earnedOn !== null} />
              <span>{r.name}<span className="sr-only">{r.earnedOn ? ', earned' : ', not earned yet'}</span></span>
            </button>
          ))}
        </div>
        <div className="mt-3 rounded-2xl bg-raised p-4">
          <h3 className="font-semibold">{shown.earnedOn ? `${shown.name} earned` : shown === next ? `Next up: ${shown.name}` : shown.name}</h3>
          <Conditions rung={shown} at={at} />
          <p className="text-sm text-dim">
            {shown.earnedOn ? `Earned ${fullDate(shown.earnedOn)}. It’s yours to keep.`
              : `${stillNeeds(shown, at)}.${shown.opensOn && shown.opensOn > today ? ` The earliest date is ${fullDate(shown.opensOn)}.` : ''}`}
          </p>
        </div>
      </Section>

      <Section title="Milestones">
        <Rows>
          <Row title="Personal records" note={latest(prs)} value={prs.length} />
          <Row title="New exercises" note={latest(tries)} value={tries.length} />
        </Rows>
        <p className="pt-3 text-sm text-dim">These are extras. You never have to lift heavier to earn a medal.</p>
      </Section>

      <Section title="How days count">
        <p className="text-sm text-dim">
          A finished workout counts when an exercise’s main muscle belongs here. One workout can count at several stations, and each station counts once a day. A medal needs both the training days and the calendar days since your first one. Rest days never set you back.
          {!STATION_RULES.backfills && ' Workouts added afterwards don’t count in this trial.'}
        </p>
      </Section>
      <PreviewControls />
    </Screen>
  )
}

const latest = (list: readonly Award[]) => (list[0] ? `Latest: ${list[0].exercise}, ${fullDate(list[0].day)}` : 'None yet')
