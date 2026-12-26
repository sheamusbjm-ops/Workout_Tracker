import { useState } from 'react'
import { BadgeArt } from '../components/BadgeArt'
import { BadgeReveal } from '../components/BadgeReveal'
import { CoachAvatar } from '../components/CoachAvatar'
import { GymHeader } from '../components/GymHeader'
import { Check, Row, Rows, Screen, Section } from '../components/kit'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { useGym } from '../components/useGym'
import { logRestDay, undoRestDay } from '../db/gym'
import { useActiveProfile } from '../db/profile'
import { plural } from '../format'
import { useSettings } from '../db/settings'
import { GymWorld, levelAt } from '../gymWorld/GymWorld'
import { MedalReveal } from '../gymWorld/MedalReveal'
import { DayStrip, Medal, StationArt } from '../gymWorld/parts'
import { BADGES } from '../logic/badges'
import { COINS_PER_WORKOUT, gymItem, itemAt, nextUp, STAGES } from '../logic/gym'
import { kitEarned, KITS, newKits } from '../logic/kits'
import { SAID } from '../logic/playerSheet'
import { STATION_RULES, type StationProgress } from '../logic/stations'

/** The one place with game elements: a room that grows with training. Nothing here changes or limits training. */
export function MyGym() {
  const { profileId, gym, news, today } = useGym()
  const [badgesSeen, setBadgesSeen] = useState(false)
  const [medalsSeen, setMedalsSeen] = useState(false)
  const [problem, setProblem] = useState('')
  const { showCoach } = useSettings()
  const profile = useActiveProfile()
  if (!gym || profileId === undefined) return <Screen><GymHeader back="#/" backLabel="Back to Train" coins={undefined} /></Screen>
  const next = STAGES[gym.stage + 1]
  const closest = nextUp(gym)
  const kits = news ? newKits(gym, news) : []
  const save = (change: Promise<unknown>) => { setProblem(''); change.catch(() => setProblem('That couldn’t be saved. Nothing changed.')) }
  const rest = { today, onRest: () => save(logRestDay(profileId)), onUndo: () => save(undoRestDay(profileId)) }
  return (
    <Screen>
      <GymHeader back="#/" backLabel="Back to Train" coins={gym.coins} />
      <GymWorld gym={gym} {...rest} />
      {gym.today.length > 0 && <p className="pt-3 text-sm text-dim">{gym.today.map((a) => SAID[a]).join(' ')}</p>}
      {/* One window at a time: badges first, then medals. */}
      {news && <BadgeReveal ids={news.badges} onDone={() => setBadgesSeen(true)} />}
      {news && news.medals.length > 0 && (badgesSeen || news.badges.length === 0) && !medalsSeen && <MedalReveal medals={news.medals} onDone={() => setMedalsSeen(true)} />}
      {news && (news.coins > 0 || news.unlocked.length > 0 || kits.length > 0) && (
        <p role="status" className="border-b border-line py-3">
          {[news.coins > 0 && `+${news.coins} coins for ${plural(news.workouts, 'workout')}.`,
            news.unlocked.length > 0 && `Ready to upgrade: ${news.unlocked.map((id) => gymItem(id)!.name).join(', ')}.`,
            kits.length > 0 && `New in your wardrobe: ${kits.map((k) => k.name).join(', ')}.`].filter(Boolean).join(' ')}
        </p>
      )}

      <DayStrip days={gym.days} {...rest} />
      {problem && <p role="alert">{problem}</p>}

      <Section title="Stations" aside={`${gym.stations.reduce((n, p) => n + p.rungs.filter((r) => r.earnedOn).length, 0)} of ${gym.stations.length * STATION_RULES.tiers.length} medals`}>
        <ul className="grid grid-cols-2 gap-2.5">
          {gym.stations.map((p) => <li key={p.station.id}><StationCard at={p} level={levelAt(gym, p.station.id)} /></li>)}
        </ul>
      </Section>

      {closest.length > 0 && (
        <Section title="Next up">
          <ul className="space-y-2">
            {closest.map((n) => {
              const inside = <>
                <span className="flex items-baseline justify-between gap-4"><span>{n.title}</span><span className="text-sm text-dim tabular-nums">{n.have} of {n.need}</span></span>
                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-control" aria-hidden><span className="block h-full rounded-full bg-mark" style={{ width: `${(n.have / n.need) * 100}%` }} /></span>
                <span className="mt-1.5 block text-sm text-dim">{n.note}</span>
              </>
              const box = 'block rounded-2xl bg-raised p-4'
              return <li key={n.id}>{n.href ? <a href={n.href} className={`${box} active:brightness-125`}>{inside}</a> : <div className={box}>{inside}</div>}</li>
            })}
          </ul>
        </Section>
      )}

      <Section title="Badges" aside={`${gym.badges.length} of ${BADGES.length}`}>
        <Rows>
          {BADGES.map((b) => {
            const earned = gym.badges.includes(b.id)
            const goal = b.id !== 'streak' || earned ? '' : gym.goal ? ` Your goal is ${plural(gym.goal, 'day')} a week.` : ' Set your training days in your profile first.'
            return (
              <li key={b.id} className="flex items-center gap-4 py-3">
                <BadgeArt id={b.id} size={48} earned={earned} />
                <span className="min-w-0 flex-1"><span className="block">{b.name}</span><span className="block text-sm text-dim">{earned ? b.earned : b.how + goal}</span></span>
                {earned && <><Check /><span className="sr-only">Earned</span></>}
              </li>
            )
          })}
        </Rows>
      </Section>

      <Section title="Room" aside={next ? `${gym.workouts} of ${next.at} workouts` : plural(gym.workouts, 'workout')}>
        <Rows>
          {STAGES.map((s, i) => (
            <Row key={s.name} title={s.name} note={s.adds} value={i <= gym.stage ? <Check /> : <span className="text-dim">{s.at} workouts</span>} />
          ))}
        </Rows>
      </Section>

      <Section title="People">
        <Rows>
          <Row href="#/gym/character" title={profile?.player_look ? 'Edit character' : 'Create your character'} chevron
            note={profile?.player_look || !profile?.coach_look ? 'You, in your gym' : 'You can start from the look you made before'} value={<PlayerAvatar size={44} alt="" />} />
          <Row href="#/gym/wardrobe" title="Wardrobe" note="Outfits you’ve earned" chevron value={`${KITS.filter((k) => kitEarned(k, gym)).length} of ${KITS.length}`} />
          {showCoach && <Row href="#/coach" title="Talk to SHEA" note="Your coach" chevron value={<CoachAvatar size={44} alt="" />} />}
        </Rows>
      </Section>
      <p className="pt-6 text-sm text-dim">
        You earn {COINS_PER_WORKOUT} coins for each workout you finish in SHEA. Imported workouts don’t count. Coins only change how this room looks, and what you earn stays yours through rest days.
      </p>
    </Screen>
  )
}

function StationCard({ at: { station: s, top, next }, level }: { at: StationProgress; level: number }) {
  return (
    <a href={`#/gym/station/${s.id}`} className="flex h-full flex-col overflow-hidden rounded-2xl bg-raised active:brightness-125">
      <span className="flex justify-center bg-hero px-2 py-3"><StationArt id={s.id} level={level} scale={0.75} /></span>
      <span className="flex flex-1 flex-col p-3">
        <span className="font-semibold leading-snug">{s.name}</span>
        <span className="text-sm text-dim">{s.trains} · {itemAt(s.id).levels[level - 1].name}</span>
        <span className="mt-auto flex min-h-10 items-center gap-2 pt-2 text-sm">{top ? <><Medal tier={top.id} earned />{top.name}</> : <span className="text-dim">No medal yet</span>}</span>
        {next ? <span className="mt-2 text-xs"><span className="block text-dim">Next: {next.name}</span><Meter name="training days" have={next.haveDays} need={next.days} />
          {next.elapsed > 0 && <Meter name="calendar days" have={next.haveElapsed} need={next.elapsed} />}</span>
          : <span className="mt-2 text-xs text-dim">Every medal earned</span>}
      </span>
    </a>
  )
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
