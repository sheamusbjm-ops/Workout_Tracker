import { COACH_LOOK } from '../logic/look'
import { CharacterImage, type PictureProps } from './CharacterImage'

/** Coach SHEA. One fixed look for everyone; nothing a person picks for their player changes it. */
export function CoachAvatar({ alt = 'SHEA, your coach', ...props }: PictureProps) {
  return <CharacterImage look={COACH_LOOK} alt={alt} {...props} />
}
