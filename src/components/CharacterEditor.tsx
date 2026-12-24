import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { updateProfile } from '../db/repo'
import type { Look, Profile } from '../db/types'
import { earlierLook, readLook } from '../logic/look'
import { CharacterBuilder } from './CharacterBuilder'
import { PlayerAvatar } from './PlayerAvatar'

/** The builder, plus a way to start from the look someone gave their coach in an older version. */
export function CharacterEditor({ profile, wardrobe = false }: { profile: Profile; wardrobe?: boolean }) {
  // What the player was before taking the earlier look, so that is never lost. undefined = not taken.
  const [before, setBefore] = useState<Look | null | undefined>(undefined)
  // The builder keeps its own copy while tapping; a new key makes it start again from the look just put in.
  const [base, setBase] = useState(() => ({ n: 0, look: readLook(profile.player_look) }))
  const earlier = earlierLook(profile)
  const gold = useLiveQuery(() => db.gym_entries.where('[profile_id+key]').equals([profile.id, 'badge:first']).count(), [profile.id], 0) > 0
  async function put(player_look: Look | null) {
    await updateProfile(profile.id, { player_look })
    setBase((b) => ({ n: b.n + 1, look: readLook(player_look) }))
  }
  const offer = 'flex min-h-14 w-full items-center gap-3 rounded-xl bg-control px-3 py-2 text-left active:bg-line'
  return (
    <div className="space-y-4">
      {before !== undefined ? (
        <button type="button" className={offer} onClick={async () => { await put(before); setBefore(undefined) }}>
          <PlayerAvatar size={44} look={readLook(before)} alt="" />
          <span className="font-medium">Undo, go back to this look</span>
        </button>
      ) : earlier && (
        <button type="button" className={offer} onClick={async () => { const was = profile.player_look; await put(earlier); setBefore(was) }}>
          <PlayerAvatar size={44} look={earlier} alt="" />
          <span><span className="block font-medium">Use the look you made before</span><span className="block text-sm text-dim">You can keep changing it after</span></span>
        </button>
      )}
      <CharacterBuilder key={base.n} start={base.look} gold={gold} wardrobe={wardrobe} onChange={(player_look) => void updateProfile(profile.id, { player_look })} />
    </div>
  )
}
