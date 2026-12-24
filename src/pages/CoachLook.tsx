import { useActiveProfile } from '../db/profile'
import { updateProfile } from '../db/repo'
import { CoachAvatar } from '../components/CoachAvatar'
import { CoachBuilder } from '../components/CoachBuilder'
import { Page } from '../components/Page'
import { BackLink } from '../components/ui'
import { readLook } from '../logic/coachLook'

/** Change how SHEA looks after the first-open interview. */
export function CoachLook() {
  const profile = useActiveProfile()
  if (!profile) return null
  return (
    <Page title="Your coach" back={<BackLink href="#/coach">Coach</BackLink>}>
      <p className="mb-4 text-sm text-zinc-400">Make SHEA look how you want. Changes save as you go.</p>
      <CoachAvatar size={240} view="full" className="mx-auto mb-4" />
      <section className="rounded-2xl bg-zinc-900 p-4"><CoachBuilder start={readLook(profile.coach_look)} onChange={(coach_look) => void updateProfile(profile.id, { coach_look })} /></section>
    </Page>
  )
}
