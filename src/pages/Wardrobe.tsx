import { useState } from 'react'
import { CharacterPreview } from '../components/CharacterPreview'
import { GymHeader } from '../components/GymHeader'
import { ActionButton, Check, QuietButton, Screen, Title } from '../components/kit'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { usePlayerLook } from '../components/playerLookContext'
import { useGym } from '../components/useGym'
import { wearKit } from '../db/gym'
import { updateProfile } from '../db/repo'
import type { Look } from '../db/types'
import { kitEarned, kitHow, KITS, wear, wornKit } from '../logic/kits'

/** Whole outfits for the player. Any of them can be tried on; the earned ones can be worn. */
export function Wardrobe() {
  const { profileId, gym } = useGym()
  const look = usePlayerLook()
  const [picked, setPicked] = useState<string | null>(null)
  // What was on before the last change, which may be a mix of colors no outfit has.
  const [before, setBefore] = useState<Look | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const header = <GymHeader back="#/gym" backLabel="Back to My Gym" coins={undefined} />
  if (!gym || !look || profileId === undefined) return <Screen>{header}</Screen>

  const worn = wornKit(look)
  const kit = KITS.find((k) => k.id === picked) ?? worn
  const mine = kit && kitEarned(kit, gym)
  async function save(change: () => Promise<unknown>) {
    if (busy) return
    setBusy(true); setProblem('')
    try { await change() } catch { setProblem('That couldn’t be saved. You’re still wearing what you had on.') }
    setBusy(false)
  }

  return (
    <Screen>
      {header}
      <Title note="Tap an outfit to try it on. Only your shirt, headband and shoes change.">Wardrobe</Title>
      <CharacterPreview trying={kit && wear(look, kit)} />
      <div className="mt-4 min-h-14">
        {!kit ? <p className="py-3 text-center text-dim">You’re wearing your own mix of colors.</p>
          : kit === worn ? <p role="status" className="flex min-h-14 items-center justify-center gap-2"><Check /> You’re wearing {kit.name}</p>
            : mine ? <ActionButton disabled={busy} onClick={() => void save(async () => { if (await wearKit(profileId, kit.id)) { setBefore(look); setPicked(null) } else setProblem('That outfit isn’t yours yet.') })}>Wear {kit.name}</ActionButton>
              : <p role="status" className="flex min-h-14 items-center justify-center text-center text-dim">{kitHow(kit)} to wear {kit.name}.</p>}
        {before && !picked && (
          <QuietButton className="mt-2 w-full" disabled={busy}
            onClick={() => void save(async () => { await updateProfile(profileId, { player_look: { ...look, shirt: before.shirt, band: before.band } }); setBefore(null) })}>
            Undo, put back what I had on
          </QuietButton>
        )}
        {problem && <p role="alert" className="pt-3">{problem}</p>}
      </div>
      <ul className="grid grid-cols-3 gap-2 pt-2">
        {KITS.map((k) => {
          const earned = kitEarned(k, gym)
          return (
            <li key={k.id}>
              <button type="button" aria-pressed={kit === k} onClick={() => setPicked(k.id)}
                className={`flex h-full w-full flex-col items-center gap-1 rounded-xl px-1 py-2 text-sm ${kit === k ? 'bg-line ring-2 ring-soft' : 'bg-raised active:bg-line'}`}>
                <PlayerAvatar size={88} view="full" look={wear(look, k)} alt="" className={`!rounded-lg ${earned ? '' : 'opacity-40'}`} />
                <span className="font-medium">{k.name}</span>
                <span className="text-xs text-dim">{k === worn ? 'Wearing' : earned ? 'Yours' : kitHow(k)}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="pt-6 text-sm text-dim">Outfits come with badges and workouts done in SHEA. Once one is yours, it stays yours.</p>
    </Screen>
  )
}
