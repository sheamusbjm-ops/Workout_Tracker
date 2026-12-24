import type { ReactNode } from 'react'
import { setSetting, useSettings } from '../db/settings'
import { layoutOf, themeOf, THEMES, TRAIN_LAYOUTS, type ThemeId, type TrainLayout } from '../logic/theme'

/** Color theme and Train layout. A tap changes the app right away. */
export function LookSection() {
  const settings = useSettings()
  return (
    <section className="mb-4 rounded-xl bg-raised p-4">
      <h2 className="text-lg font-semibold">Look</h2>
      <Choices label="Colors" name="theme" options={THEMES} value={themeOf(settings.theme).id}
        onPick={(id) => setSetting('theme', id)} picture={(id) => <Swatch id={id} />} />
      <Choices label="Train screen" name="train-layout" options={TRAIN_LAYOUTS} value={layoutOf(settings.trainLayout).id}
        onPick={(id) => setSetting('trainLayout', id)} picture={(id) => <Sketch id={id} />} />
      {settings.showGym && <p className="mt-3 text-sm text-dim">My Gym always keeps its own look.</p>}
    </section>
  )
}

/** Turn whole parts of SHEA off. This hides them; it never deletes anything. */
export function FeatureSection() {
  const { showGym, showCoach } = useSettings()
  return (
    <section className="mb-4 rounded-xl bg-raised p-4">
      <h2 className="text-lg font-semibold">Keep it simple</h2>
      <Switch label="Strictly business" note="Turns off My Gym: no player, coins or badges. Just workouts and tracking."
        on={!showGym} onChange={(on) => setSetting('showGym', !on)} />
      <Switch label="Turn off Coach SHEA" note="No chat, tips, check-in questions or weekly review, and nothing is sent to AI. A training plan stops setting your weights."
        on={!showCoach} onChange={(on) => setSetting('showCoach', !on)} />
      <p className="mt-3 text-sm text-dim">
        Nothing is deleted. Turn either one back on and it’s how you left it
        {!showGym && ', and workouts you finish meanwhile still earn their coins'}.
      </p>
    </section>
  )
}

function Choices<T extends string>({ label, name, options, value, onPick, picture }: {
  label: string; name: string; options: readonly { id: T; name: string; note: string }[]; value: T
  onPick: (id: T) => void; picture: (id: T) => ReactNode
}) {
  return (
    <fieldset className="mt-3">
      <legend className="text-sm text-dim">{label}</legend>
      <div className="mt-1 divide-y divide-line">
        {options.map((o) => (
          <label key={o.id} className="flex min-h-16 cursor-pointer items-center gap-4 py-2">
            {picture(o.id)}
            <span className="min-w-0 flex-1"><span className="block font-medium">{o.name}</span><span className="block text-sm text-dim">{o.note}</span></span>
            <input type="radio" name={name} className="h-6 w-6 shrink-0 accent-soft" checked={value === o.id} onChange={() => onPick(o.id)} />
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Switch({ label, note, on, onChange }: { label: string; note: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="mt-2 flex min-h-16 cursor-pointer items-center gap-4 py-1">
      <span className="flex-1"><span className="block font-medium">{label}</span><span className="block text-sm text-dim">{note}</span></span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden className="flex h-8 w-13 shrink-0 items-center rounded-full border border-dim bg-control p-1 transition-colors peer-checked:border-soft peer-checked:bg-soft peer-focus-visible:ring-2 peer-focus-visible:ring-soft peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-raised peer-checked:[&>span]:translate-x-5 peer-checked:[&>span]:bg-ink">
        <span className="h-5.5 w-5.5 rounded-full bg-dim transition-transform" />
      </span>
    </label>
  )
}

/** A tiny Up next card in the theme's own colors, from theme.css. */
function Swatch({ id }: { id: ThemeId }) {
  return (
    <span aria-hidden data-theme={id} className="flex h-12 w-16 shrink-0 flex-col justify-between rounded-lg border border-line bg-linear-135 from-hero to-ink p-1.5">
      <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-mark" /><span className="h-1.5 w-7 rounded-full bg-soft" /></span>
      <span className="h-3.5 rounded bg-accent" />
    </span>
  )
}

function Sketch({ id }: { id: TrainLayout }) {
  const box = 'fill-control', line = 'fill-dim', go = 'fill-accent'
  return (
    <svg viewBox="0 0 64 48" className="h-12 w-16 shrink-0 rounded-lg border border-line bg-ink" aria-hidden>
      {id === 'overview' ? <>
        <rect x="6" y="5" width="52" height="20" rx="3" className={box} /><rect x="10" y="9" width="20" height="3" rx="1.5" className={line} /><rect x="10" y="16" width="44" height="6" rx="2" className={go} />
        {[6, 24.5, 43].map((x) => <rect key={x} x={x} y="28" width="15" height="7" rx="2" className={box} />)}<rect x="6" y="38" width="52" height="6" rx="2" className={box} />
      </> : <>
        {[7, 15, 23, 31].map((y) => <g key={y} className={line}><rect x="6" y={y} width="26" height="3" rx="1.5" /><rect x="46" y={y} width="12" height="3" rx="1.5" /></g>)}
        <rect x="6" y="38" width="52" height="6" rx="2" className={go} />
      </>}
    </svg>
  )
}
