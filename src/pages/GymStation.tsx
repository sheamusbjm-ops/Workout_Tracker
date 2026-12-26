import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Coins, GymHeader } from '../components/GymHeader'
import { ActionButton, QuietButton, Row, Rows, Screen, Section, Title } from '../components/kit'
import { useGym } from '../components/useGym'
import { buyUpgrade, loadMilestones, type Gym } from '../db/gym'
import { plural } from '../format'
import { MedalReveal } from '../gymWorld/MedalReveal'
import { Conditions, fullDate, Medal, StationArt, stillNeeds } from '../gymWorld/parts'
import { itemAt } from '../logic/gym'
import { station, type Award, type Station, type TierId } from '../logic/stations'

/** One machine: the next medal, the whole ladder, its upgrades, and the PRs and first tries that never decide a medal. */
export function GymStation({ id }: { id: string | undefined }) {
  const { profileId, gym, news, today } = useGym()
  const at = station(id)
  const milestones = useLiveQuery(async () => (profileId === undefined || !at ? undefined : loadMilestones(profileId, at.id)), [profileId, at?.id, today])
  const [picked, setPicked] = useState<TierId | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [seen, setSeen] = useState(false)
  const header = <GymHeader back="#/gym" backLabel="Back to My Gym" coins={gym?.coins} />
  if (!at) return <Screen>{header}<p className="pt-6">There’s nothing to see here yet.</p></Screen>
  if (!gym || profileId === undefined) return <Screen>{header}</Screen>
  const { days, firstDay, rungs, next } = gym.stations.find((p) => p.station.id === at.id)!
  // The next medal is open first.
  const shown = rungs.find((r) => r.id === picked) ?? next ?? rungs.at(-1)!
  const level = Math.max(1, gym.items.find((i) => i.id === itemAt(at.id).id)!.level)
  return (
    <Screen>
      {header}
      <div className="flex justify-center pt-4"><StationArt id={at.id} level={level + (previewing ? 1 : 0)} scale={2} /></div>
      <Title note={firstDay ? `${plural(days, at.day)} since ${fullDate(firstDay)}` : `${at.trains}. No ${at.day}s yet.`}>{at.name}</Title>
      {news && news.medals.length > 0 && !seen && <MedalReveal medals={news.medals} onDone={() => setSeen(true)} />}

      <Section title="Medals" aside={`${rungs.filter((r) => r.earnedOn).length} of ${rungs.length}`}>
        <div role="group" aria-label="Medals of this station" className="grid grid-cols-5">
          {rungs.map((r) => (
            <button key={r.id} type="button" aria-pressed={r === shown} onClick={() => setPicked(r.id)}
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

      <Upgrades at={at} gym={gym} profileId={profileId} previewing={previewing} onPreview={setPreviewing} />

      <Section title="Milestones">
        <Rows>
          <Row title="Personal records" note={latest(milestones?.prs)} value={milestones?.prs.length} />
          <Row title="New exercises" note={latest(milestones?.tries)} value={milestones?.tries.length} />
        </Rows>
        <p className="pt-3 text-sm text-dim">These are extras. You never have to lift heavier to earn a medal.</p>
      </Section>

      <Section title="How days count">
        <p className="text-sm text-dim">
          A workout done in SHEA counts when an exercise’s main muscle belongs here. One workout can count at several stations, and each station counts once a day. A medal needs both the training days and the calendar days since your first one. Imported workouts don’t count, and rest days never set you back.
        </p>
      </Section>
    </Screen>
  )
}

const latest = (list: readonly Award[] | undefined) => (!list ? undefined : list[0] ? `Latest: ${list[0].exercise}, ${fullDate(list[0].day)}` : 'None yet')

/** What the coins are for: the same machine in a better metal. It changes the look and nothing else. */
function Upgrades({ at, gym, profileId, previewing, onPreview }: { at: Station; gym: Gym; profileId: number; previewing: boolean; onPreview: (on: boolean) => void }) {
  const item = itemAt(at.id), state = gym.items.find((i) => i.id === item.id)!
  const level = Math.max(1, state.level), next = item.levels[level], locked = state.level === 0
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const short = next ? next.cost - gym.coins : 0

  async function upgrade() {
    if (busy) return
    setBusy(true); setProblem('')
    try {
      const answer = await buyUpgrade(profileId, item.id, level + 1)
      if (answer.ok) { setDone(true); onPreview(false) }
      // Another tab got there first: the screen already shows the new level, and nothing was charged here.
      else if (answer.why !== 'owned') setProblem('That didn’t go through. No coins were used.')
    } catch { setProblem('That couldn’t be saved. No coins were used.') }
    setBusy(false)
  }

  return (
    <Section title="Equipment" aside={`Level ${level} of ${item.levels.length}`}>
      <div className="rounded-2xl bg-raised p-4">
        <div className="flex items-center justify-between gap-4">
          <p role="status"><span className="block font-semibold">{item.levels[level - 1].name}</span>
            <span className="block text-sm text-dim">{done ? 'Upgrade complete' : next ? `Next: ${next.name}` : 'This is the highest level.'}</span></p>
          {next && <QuietButton aria-pressed={previewing} className="shrink-0 bg-control" onClick={() => onPreview(!previewing)}>{previewing ? 'Back to yours' : `Preview ${next.name}`}</QuietButton>}
        </div>
        {next && locked && <p className="mt-3 text-sm text-dim">{Math.min(state.count, item.need)} of {item.need} {item.kind} workouts to open its upgrades. {item.how}</p>}
        {next && !locked && (
          <ActionButton className="mt-4" disabled={busy || short > 0} onClick={() => void upgrade()}>
            {short > 0 ? `Earn ${short} more coins` : <span className="flex items-center justify-center gap-2">Upgrade for <Coins n={next.cost} /></span>}
          </ActionButton>
        )}
        {problem && <p role="alert" className="pt-3">{problem}</p>}
      </div>
    </Section>
  )
}
