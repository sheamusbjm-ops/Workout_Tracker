import { CharacterEditor } from '../components/CharacterEditor'
import { GymHeader } from '../components/GymRoom'
import { Screen, Title } from '../components/kit'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { useActiveProfile } from '../db/profile'

/** Create or edit the player. Coach SHEA has one fixed look and is not changed here. */
export function Character() {
  const profile = useActiveProfile()
  return (
    <Screen>
      <GymHeader back="#/gym" backLabel="Back to My Gym" coins={undefined} />
      {profile && <>
        <Title note="This is you in My Gym. Changes save as you go.">{profile.player_look ? 'Edit character' : 'Create your character'}</Title>
        <PlayerAvatar size={220} view="full" className="mx-auto mb-5 block" />
        <CharacterEditor profile={profile} />
      </>}
    </Screen>
  )
}
