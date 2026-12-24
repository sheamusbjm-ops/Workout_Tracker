import { BadgeArt } from '../components/BadgeArt'
import { BadgeReveal } from '../components/BadgeReveal'
import { CoachAvatar } from '../components/CoachAvatar'
import { GymHeader, GymRoom } from '../components/GymRoom'
import { Check, Row, Rows, Screen, Section } from '../components/kit'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { useGym } from '../components/useGym'
import { useActiveProfile } from '../db/profile'
import { plural } from '../format'
import { useSettings } from '../db/settings'
import { BADGES } from '../logic/badges'
import { COINS_PER_WORKOUT, gymItem, STAGES } from '../logic/gym'
import { SAID } from '../logic/playerSheet'

/** The one place with game elements: a room that grows with training. Nothing here changes or limits training. */
export function MyGym() {
  const { gym, news } = useGym()
  const { showCoach } = useSettings()
  const profile = useActiveProfile()
  if (!gym) return <Screen><GymHeader back="#/" backLabel="Back to Train" coins={undefined} /></Screen>
  const next = STAGES[gym.stage + 1]
  const rack = gym.items.find((i) => i.id === 'dumbbell-rack')!.level
  return (
    <Screen>
      <GymHeader back="#/" backLabel="Back to Train" coins={gym.coins} />
      <GymRoom stage={gym.stage} rack={rack} acts={gym.today} />
      {gym.today.length > 0 && <p className="pt-3 text-sm text-dim">{gym.today.map((a) => SAID[a]).join(' ')}</p>}
      {news && <BadgeReveal ids={news.badges} />}
      {news && (news.coins > 0 || news.unlocked.length > 0) && (
        <p role="status" className="border-b border-line py-3">
          {[news.coins > 0 && `+${news.coins} coins for ${plural(news.workouts, 'workout')}.`,
            news.unlocked.length > 0 && `Unlocked: ${news.unlocked.map((id) => gymItem(id)!.name).join(', ')}.`].filter(Boolean).join(' ')}
        </p>
      )}

      <Section title="Equipment">
        <Rows>
          {gym.items.map(({ id, level, count }) => {
            const item = gymItem(id)!
            const up = item.levels[level]
            const locked = level === 0
            const note = locked ? `${Math.min(count, item.need)} of ${item.need} ${item.kind} workouts`
              : item.drawn ? `Level ${level} · ${item.levels[level - 1].name}` : 'Unlocked. Its picture is on the way.'
            return <Row key={id} title={item.name} note={note} chevron={item.drawn} href={item.drawn ? `#/gym/${id}` : undefined}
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
          {showCoach && <Row href="#/coach" title="Talk to SHEA" note="Your coach" chevron value={<CoachAvatar size={44} alt="" />} />}
        </Rows>
      </Section>
      <p className="pt-6 text-sm text-dim">
        You earn {COINS_PER_WORKOUT} coins for each workout you finish in SHEA. Imported workouts don’t count. Coins only change how this room looks, and what you earn stays yours through rest days.
      </p>
    </Screen>
  )
}
