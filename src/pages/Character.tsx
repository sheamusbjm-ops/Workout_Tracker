import { CharacterEditor } from '../components/CharacterEditor'
import { CharacterPreview } from '../components/CharacterPreview'
import { GymHeader } from '../components/GymRoom'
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
        <p className="mb-5 text-sm text-dim">Hairstyle, build, facial hair and glasses show in your portrait. Your moving player will get them when their art is ready.</p>
        <CharacterEditor profile={profile} wardrobe />
      </>}
    </Screen>
  )
}
