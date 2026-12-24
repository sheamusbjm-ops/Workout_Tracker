import { useState } from 'react'
import type { Look } from '../db/types'
import { BANDS, BEARDS, BUILDS, EARNED_SHIRTS, FACES, HAIR_COLORS, HAIRS, randomLook, SHIRTS, SKINS, type Swatch } from '../logic/look'
import type { Option } from '../logic/profile'
import { PlayerAvatar } from './PlayerAvatar'

const TABS = ['Body', 'Hair', 'Face', 'Outfit'] as const

/** Pick how the player looks. Every tap saves, so the character on screen changes right away. */
export function CharacterBuilder({ start, gold, wardrobe, onChange }: { start: Look; gold: boolean; /** link to the wardrobe; not during the first interview, which it would leave */ wardrobe: boolean; onChange: (look: Look) => void }) {
  const [look, setLook] = useState(start)
  const [tab, setTab] = useState<(typeof TABS)[number]>('Body')
  function apply(next: Look) { setLook(next); onChange(next) }
  const set = (changes: Partial<Look>) => apply({ ...look, ...changes })

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <div role="group" aria-label="What to change" className="grid flex-1 grid-cols-4 gap-1 rounded-xl bg-ink p-1 text-sm">
          {TABS.map((t) => (
            <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}
              className={`h-11 rounded-lg ${tab === t ? 'bg-line font-semibold' : 'text-dim'}`}>{t}</button>
          ))}
        </div>
        <button type="button" onClick={() => apply(randomLook())} className="min-h-12 rounded-xl px-2 text-sm text-soft">Surprise me</button>
      </div>

      <div className="min-h-54 space-y-4">
        {tab === 'Body' && <>
          <Pictures label="Build" view="full" options={BUILDS} value={look.build} preview={(build) => ({ ...look, build })} onPick={(build) => set({ build })} />
          <Colors label="Skin tone" options={SKINS} value={look.skin} onPick={(skin) => set({ skin })} />
        </>}
        {tab === 'Hair' && <>
          <Pictures label="Hair" options={HAIRS} value={look.hair} preview={(hair) => ({ ...look, hair })} onPick={(hair) => set({ hair })} />
          <Colors label="Hair color" options={HAIR_COLORS} value={look.hair_color} onPick={(hair_color) => set({ hair_color })} />
        </>}
        {tab === 'Face' && <>
          <Pictures label="Face shape" options={FACES} value={look.face} preview={(face) => ({ ...look, face })} onPick={(face) => set({ face })} />
          <Pictures label="Facial hair" options={BEARDS} value={look.beard} preview={(beard) => ({ ...look, beard })} onPick={(beard) => set({ beard })} />
          <button type="button" aria-pressed={look.glasses} onClick={() => set({ glasses: !look.glasses })}
            className={`min-h-12 w-full rounded-xl px-4 text-left font-medium ${look.glasses ? 'bg-soft text-ink' : 'bg-control active:bg-line'}`}>
            Glasses
          </button>
        </>}
        {tab === 'Outfit' && <>
          {wardrobe && <a href="#/gym/wardrobe" className="flex min-h-12 items-center justify-between rounded-xl bg-control px-4 font-medium active:bg-line">Whole outfits in your wardrobe <span aria-hidden className="text-dim">›</span></a>}
          <p className="mb-1 text-sm text-dim">Shirt{EARNED_SHIRTS.some((s) => s.value === look.shirt) && '. You have an earned one on. It stays in your wardrobe if you pick a color.'}</p>
          <Colors label="Shirt color" options={SHIRTS} value={look.shirt} onPick={(shirt) => set({ shirt })} />
          <p className="mb-1 text-sm text-dim">Headband and shoes{!gold && '. Gold comes with the First try badge.'}</p>
          <Colors label="Headband and shoe color" options={BANDS} value={look.band} locked={gold ? undefined : 'gold'} onPick={(band) => set({ band })} />
        </>}
      </div>
    </div>
  )
}

/** Choices shown as small pictures of the player with that option on. */
function Pictures<T extends string>({ label, options, value, preview, onPick, view = 'face' }: {
  label: string; options: readonly Option<T>[]; value: T; preview: (v: T) => Look; onPick: (v: T) => void; view?: 'face' | 'full'
}) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-4 gap-2">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onPick(o.value)}
          className={`flex flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-xs ${value === o.value ? 'bg-line font-semibold ring-2 ring-soft' : 'bg-control text-soft active:bg-line'}`}>
          <PlayerAvatar size={view === 'face' ? 44 : 72} view={view} look={preview(o.value)} alt="" className="!rounded-lg" />
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Colors<T extends string>({ label, options, value, locked, onPick }: {
  label: string; options: readonly Pick<Swatch<T>, 'value' | 'label' | 'dot'>[]; value: T; locked?: T; onPick: (v: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-3 p-1">
      {options.map((o) => (
        <button key={o.value} type="button" aria-label={o.label} aria-pressed={value === o.value} disabled={o.value === locked} onClick={() => onPick(o.value)}
          className={`h-11 w-11 rounded-full disabled:opacity-25 ${value === o.value ? 'ring-2 ring-soft ring-offset-4 ring-offset-raised' : 'ring-1 ring-line'}`}
          style={{ background: o.dot }} />
      ))}
    </div>
  )
}
