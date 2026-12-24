import { useState } from 'react'
import { Coins, GymHeader, GymRoom, standing } from '../components/GymRoom'
import { ActionButton, PinnedAction, QuietButton, Row, Rows, Screen } from '../components/kit'
import { useGym } from '../components/useGym'
import { buyUpgrade, placeItem } from '../db/gym'
import { gymItem } from '../logic/gym'

/** One piece of equipment: what it takes to unlock it, whether it's out or in storage, and the next level. */
export function GymItemPage({ id }: { id: string }) {
  const { profileId, gym } = useGym()
  const item = gymItem(id)
  const state = gym?.items.find((i) => i.id === id)
  const [previewing, setPreviewing] = useState(false)
  const [bought, setBought] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  if (!item) return <Screen><GymHeader back="#/gym" backLabel="Back to My Gym" coins={gym?.coins} /><p className="pt-6">There’s nothing to see here yet.</p></Screen>
  if (!gym || !state) return <Screen><GymHeader back="#/gym" backLabel="Back to My Gym" coins={undefined} /></Screen>

  const { level, count } = state
  const next = item.levels[level]
  const locked = level === 0
  const done = bought !== null && bought === level
  const short = next ? next.cost - gym.coins : 0
  const shown = previewing && next && !done ? level + 1 : level
  const out = gym.room[item.spot] === id
  const inPlace = !out && gym.room[item.spot] ? gymItem(gym.room[item.spot]!) : undefined

  async function move() {
    if (busy || profileId === undefined) return
    setBusy(true); setProblem('')
    try { if (!(await placeItem(profileId, id, !out))) setProblem('That couldn’t be moved.') } catch { setProblem('That couldn’t be saved. Nothing moved.') }
    setBusy(false)
  }

  async function upgrade() {
    if (busy || profileId === undefined) return
    setBusy(true); setProblem('')
    try {
      const target = level + 1
      const answer = await buyUpgrade(profileId, id, target)
      if (answer.ok) { setBought(target); setPreviewing(false) }
      // Another tab got there first: the screen already shows the new level, and nothing was charged here.
      else if (answer.why !== 'owned') setProblem('That didn’t go through. No coins were used.')
    } catch { setProblem('That couldn’t be saved. No coins were used.') }
    setBusy(false)
  }

  return (
    <Screen dock="pinned">
      <GymHeader back="#/gym" backLabel="Back to My Gym" coins={gym.coins} />
      {/* This item always shows here, also from storage, so a preview is never of an empty spot. */}
      <GymRoom stage={gym.stage} items={{ ...standing(gym), [item.spot]: out || !locked || previewing ? { id, level: shown } : standing(gym)[item.spot] }}>{done && id === 'dumbbell-rack' && <Sparkle />}</GymRoom>

      {next && !done && (
        <div role="group" aria-label="Show" className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-raised p-1">
          {([[false, locked ? 'Now' : `Now: ${item.levels[level - 1].name}`], [true, `Preview: ${next.name}`]] as const).map(([v, text]) => (
            <button key={text} type="button" aria-pressed={previewing === v} onClick={() => setPreviewing(v)}
              className={`min-h-11 rounded-lg ${previewing === v ? 'bg-soft font-semibold text-ink' : ''}`}>{text}</button>
          ))}
        </div>
      )}

      <p role="status" className="mt-5 text-dim">
        {done ? 'Upgrade complete' : locked ? `Locked · ${Math.min(count, item.need)} of ${item.need} ${item.kind} workouts` : `Unlocked · ${item.need} ${item.kind} workouts`}
      </p>
      <h1 className="mt-0.5 text-[1.75rem] font-semibold leading-tight">{item.name}</h1>
      <p className="mt-1 text-dim">{locked ? item.how : `Level ${level} · ${item.levels[level - 1].name}`}</p>

      <div className="mt-5">
        {locked && <p className="border-y border-line py-3">The first level is free once it’s unlocked. Every exercise is already open to you.</p>}
        {done && (
          <Rows label="After the upgrade">
            <Row title="Paid" value={<Coins n={item.levels[level - 1].cost} />} />
            <Row title="Balance left" value={<Coins n={gym.coins} />} />
            {next && <Row title={`Next: Level ${level + 1} · ${next.name}`} value={<Coins n={next.cost} />} />}
          </Rows>
        )}
        {!locked && !done && (
          <div className="flex items-center justify-between gap-4 border-y border-line py-3">
            <span role="status"><span className="block">{out ? 'In your gym' : 'In storage'}</span>
              <span className="block text-sm text-dim">{out ? 'Storing it keeps its level.' : inPlace ? `Takes the place of your ${inPlace.name.toLowerCase()}.` : 'Its spot is free.'}</span></span>
            <QuietButton disabled={busy} onClick={() => void move()} className="shrink-0">{out ? 'Put in storage' : 'Put in gym'}</QuietButton>
          </div>
        )}
        {!next && !done && <p className="pt-3 text-dim">This is the highest level.</p>}
      </div>
      {problem && <p role="alert" className="pt-3">{problem}</p>}

      {(done || (!locked && next)) && (
        <PinnedAction>
          {!done && (
            <p className="flex items-center justify-between pb-3">
              <span className="flex items-center gap-2">Balance <Coins n={gym.coins} /></span>
              {short <= 0 && <span className="flex items-center gap-2 text-dim">After <Coins n={-short} className="text-soft" /></span>}
            </p>
          )}
          {done ? <a href="#/gym" className="flex min-h-14 w-full items-center justify-center rounded-xl bg-raised text-lg font-semibold">Done</a>
            : <ActionButton disabled={busy || short > 0} onClick={() => void upgrade()}>
              {short > 0 ? `Earn ${short} more coins` : `Upgrade · ${next!.cost} coins`}
            </ActionButton>}
        </PinnedAction>
      )}
    </Screen>
  )
}

const Sparkle = () => (
  <svg viewBox="0 0 595 516" className="pointer-events-none absolute inset-0 h-full w-full motion-safe:animate-pulse" aria-hidden>
    <path fill="#fff3b0" d="M522 196l4 14 14 4-14 4-4 14-4-14-14-4 14-4zM547 224l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" />
  </svg>
)
