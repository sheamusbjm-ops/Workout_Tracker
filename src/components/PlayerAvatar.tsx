import type { Look } from '../db/types'
import { CharacterImage, type PictureProps } from './CharacterImage'
import { usePlayerLook } from './playerLookContext'

/** The player, this person's own character. `look` shows another look than the saved one, for previews while choosing. */
export function PlayerAvatar({ look, alt = 'Your character', ...props }: PictureProps & { look?: Look }) {
  const saved = usePlayerLook()
  return <CharacterImage look={look ?? saved} alt={alt} {...props} />
}
