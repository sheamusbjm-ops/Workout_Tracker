import { useState } from 'react'
import type { CoachLook } from '../db/types'
import { BEARDS, BUILDS, FACES, HAIR_COLORS, HAIRS, randomLook, SHIRTS, SKINS, type Swatch } from '../logic/coachLook'
import type { Option } from '../logic/profile'
import { CoachAvatar } from './CoachAvatar'

const TABS = ['Body', 'Hair', 'Face', 'Shirt'] as const

/** Pick how SHEA looks. Every tap saves, so the coach on screen changes right away. */
export function CoachBuilder({ start, onChange }: { start: CoachLook; onChange: (look: CoachLook) => void }) {
  const [look, setLook] = useState(start)
  const [tab, setTab] = useState<(typeof TABS)[number]>('Body')
  function apply(next: CoachLook) { setLook(next); onChange(next) }
  const set = (changes: Partial<CoachLook>) => apply({ ...look, ...changes })

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <div role="group" aria-label="What to change" className="grid flex-1 grid-cols-4 gap-1 rounded-xl bg-zinc-950 p-1 text-sm">
          {TABS.map((t) => (
            <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}
              className={`h-10 rounded-lg ${tab === t ? 'bg-zinc-700 font-semibold' : 'text-zinc-400'}`}>{t}</button>
          ))}
        </div>
        <button type="button" onClick={() => apply(randomLook())} className="min-h-12 rounded-xl px-2 text-sm text-amber-200">Surprise me</button>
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
            className={`min-h-12 w-full rounded-xl px-4 text-left font-medium ${look.glasses ? 'bg-zinc-100 text-zinc-950' : 'bg-zinc-800 active:bg-zinc-700'}`}>
            Glasses
          </button>
        </>}
        {tab === 'Shirt' && <Colors label="Shirt color" options={SHIRTS} value={look.shirt} onPick={(shirt) => set({ shirt })} />}
      </div>
    </div>
  )
}

/** Choices shown as small pictures of your coach with that option on. */
function Pictures<T extends string>({ label, options, value, preview, onPick, view = 'face' }: {
  label: string; options: readonly Option<T>[]; value: T; preview: (v: T) => CoachLook; onPick: (v: T) => void; view?: 'face' | 'full'
}) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-4 gap-2">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onPick(o.value)}
          className={`flex flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-xs ${value === o.value ? 'bg-zinc-700 font-semibold ring-2 ring-zinc-100' : 'bg-zinc-800 text-zinc-300 active:bg-zinc-700'}`}>
          <CoachAvatar size={view === 'face' ? 44 : 72} view={view} look={preview(o.value)} alt="" className="!rounded-lg" />
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Colors<T extends string>({ label, options, value, onPick }: {
  label: string; options: readonly Swatch<T>[]; value: T; onPick: (v: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-3 p-1">
      {options.map((o) => (
        <button key={o.value} type="button" aria-label={o.label} aria-pressed={value === o.value} onClick={() => onPick(o.value)}
          className={`h-11 w-11 rounded-full ${value === o.value ? 'ring-2 ring-zinc-100 ring-offset-4 ring-offset-zinc-900' : 'ring-1 ring-zinc-600'}`}
          style={{ background: o.dot }} />
      ))}
    </div>
  )
}
