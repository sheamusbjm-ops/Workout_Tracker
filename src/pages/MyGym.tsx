import { Suspense } from 'react'
import { BadgeArt } from '../components/BadgeArt'
import { BadgeReveal } from '../components/BadgeReveal'
import { CoachAvatar } from '../components/CoachAvatar'
import { GymHeader, GymRoom, standing } from '../components/GymRoom'
import { Check, Row, Rows, Screen, Section } from '../components/kit'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { useGym } from '../components/useGym'
import { useActiveProfile } from '../db/profile'
import { plural } from '../format'
import { useSettings } from '../db/settings'
import { BADGES } from '../logic/badges'
import { COINS_PER_WORKOUT, gymItem, nextUp, STAGES } from '../logic/gym'
import { kitEarned, KITS, newKits } from '../logic/kits'
import { SAID } from '../logic/playerSheet'
import { GymWorld, StationsPanel } from '../preview/stations'

/** The one place with game elements: a room that grows with training. Nothing here changes or limits training. */
export function MyGym() {
  const { gym, news } = useGym()
  const { showCoach } = useSettings()
  const profile = useActiveProfile()
  if (!gym) return <Screen><GymHeader back="#/" backLabel="Back to Train" coins={undefined} /></Screen>
  const next = STAGES[gym.stage + 1]
  const closest = nextUp(gym)
  const kits = news ? newKits(gym, news) : []
  return (
    <Screen>
      <GymHeader back="#/" backLabel="Back to Train" coins={gym.coins} />
      {GymWorld ? <Suspense fallback={<div className="h-156" />}><GymWorld /></Suspense>
        : <GymRoom stage={gym.stage} items={standing(gym)} acts={gym.today} />}
      {gym.today.length > 0 && <p className="pt-3 text-sm text-dim">{gym.today.map((a) => SAID[a]).join(' ')}</p>}
      {news && <BadgeReveal ids={news.badges} />}
      {news && (news.coins > 0 || news.unlocked.length > 0 || kits.length > 0) && (
        <p role="status" className="border-b border-line py-3">
          {[news.coins > 0 && `+${news.coins} coins for ${plural(news.workouts, 'workout')}.`,
            news.unlocked.length > 0 && `Unlocked: ${news.unlocked.map((id) => gymItem(id)!.name).join(', ')}.`,
            kits.length > 0 && `New in your wardrobe: ${kits.map((k) => k.name).join(', ')}.`].filter(Boolean).join(' ')}
        </p>
      )}

      {StationsPanel && <Suspense fallback={null}><StationsPanel /></Suspense>}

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

      <Section title="Equipment">
        <Rows>
          {gym.items.map(({ id, level, count }) => {
            const item = gymItem(id)!
            const up = item.levels[level]
            const locked = level === 0
            const note = locked ? `${Math.min(count, item.need)} of ${item.need} ${item.kind} workouts`
              : `Level ${level} · ${item.levels[level - 1].name} · ${gym.room[item.spot] === id ? 'In your gym' : 'In storage'}`
            return <Row key={id} title={item.name} note={note} chevron href={`#/gym/${id}`}
              value={locked ? <span className="text-dim">Locked</span> : up ? `${up.cost} coins` : <Check />} />
          })}
        </Rows>
      </Section>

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
