import { CharacterEditor } from '../components/CharacterEditor'
import { CharacterPreview } from '../components/CharacterPreview'
import { GymHeader } from '../components/GymHeader'
import { Screen, Title } from '../components/kit'
import { useActiveProfile } from '../db/profile'

/** Create or edit the player. Coach SHEA has one fixed look and is not changed here. */
export function Character() {
  const profile = useActiveProfile()
  return (
    <Screen>
      <GymHeader back="#/gym" backLabel="Back to My Gym" coins={undefined} />
      {profile && <>
        <Title note="This is you in My Gym. Changes save as you go.">{profile.player_look ? 'Edit character' : 'Create your character'}</Title>
        <CharacterPreview className="mb-3" />
        <p className="mb-5 text-sm text-dim">Build, facial hair and glasses show in your portrait for now. In the gym your player has loose waves or a headband, whichever is closer to your hairstyle.</p>
        <CharacterEditor profile={profile} wardrobe />
      </>}
    </Screen>
  )
}
