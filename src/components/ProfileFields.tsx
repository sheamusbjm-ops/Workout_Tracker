// Form controls shared by the coach interview and the profile screen.
import { useState } from 'react'
import type { Unit } from '../db/types'
import { cmToFtIn, ftInToCm, validHeight, type Option } from '../logic/profile'
import { TextInput } from './ui'

const picked = 'bg-zinc-100 text-zinc-950'

export function ChoiceList<T extends string | number>({ options, value, onPick, label }: {
  options: readonly Option<T>[]; value: T | null; onPick: (v: T) => void; label: string
}) {
  return (
    <div role="group" aria-label={label} className="space-y-2">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onPick(o.value)}
          className={`block min-h-12 w-full rounded-xl px-4 py-2.5 text-left ${value === o.value ? picked : 'bg-zinc-800 active:bg-zinc-700'}`}>
          <span className="block font-medium">{o.label}</span>
          {o.note && <span className={`block text-sm ${value === o.value ? 'text-zinc-600' : 'text-zinc-400'}`}>{o.note}</span>}
        </button>
      ))}
    </div>
  )
}

export function NumberChips({ options, value, onPick, label }: {
  options: readonly Option<number>[]; value: number | null; onPick: (v: number) => void; label: string
}) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-7 gap-1.5">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onPick(o.value)}
          className={`h-12 rounded-xl text-lg tabular-nums ${value === o.value ? picked : 'bg-zinc-800 active:bg-zinc-700'}`}>{o.label}</button>
      ))}
    </div>
  )
}

export function MultiChips({ options, value, onChange, label }: {
  options: readonly string[]; value: readonly string[]; onChange: (v: string[]) => void; label: string
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o)
        return (
          <button key={o} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((v) => v !== o) : [...value, o])}
            className={`min-h-11 rounded-full px-4 text-sm ${on ? picked : 'bg-zinc-800 active:bg-zinc-700'}`}>{o}</button>
        )
      })}
    </div>
  )
}

export function UnitToggle({ unit, onChange, labels }: { unit: Unit; onChange: (u: Unit) => void; labels: Record<Unit, string> }) {
  return (
    <div role="group" aria-label="Units" className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-950 p-1 text-sm">
      {(['lb', 'kg'] as const).map((u) => (
        <button key={u} type="button" aria-pressed={unit === u} onClick={() => onChange(u)}
          className={`h-10 rounded-lg ${unit === u ? 'bg-zinc-700 font-semibold' : 'text-zinc-400'}`}>{labels[u]}</button>
      ))}
    </div>
  )
}

/** Height as feet and inches or centimeters. Reports null when empty, 'invalid' when it can't be right. */
export function HeightInput({ cm, unit, onChange }: { cm: number | null; unit: Unit; onChange: (v: number | null | 'invalid') => void }) {
  const start = cm === null ? null : cmToFtIn(cm)
  const [ft, setFt] = useState(start ? String(start.ft) : '')
  const [inch, setInch] = useState(start ? String(start.inch) : '')
  const [metric, setMetric] = useState(cm === null ? '' : String(Math.round(cm)))

  function report(value: number | null) { onChange(value === null ? null : validHeight(value) ? value : 'invalid') }
  const int = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : NaN)
  function imperial(f: string, i: string) {
    setFt(f); setInch(i)
    if (!f.trim() && !i.trim()) return report(null)
    const inches = i.trim() ? int(i) : 0
    report(inches < 12 ? ftInToCm(int(f), inches) : NaN)
  }

  if (unit === 'kg') {
    return <TextInput inputMode="numeric" aria-label="Height in centimeters" placeholder="Height, cm" value={metric} className="!bg-zinc-800"
      onChange={(e) => { setMetric(e.target.value); report(e.target.value.trim() ? int(e.target.value) : null) }} />
  }
  return (
    <div className="grid grid-cols-2 gap-2">
      <TextInput inputMode="numeric" aria-label="Height, feet" placeholder="Feet" value={ft} className="!bg-zinc-800" onChange={(e) => imperial(e.target.value, inch)} />
      <TextInput inputMode="numeric" aria-label="Height, inches" placeholder="Inches" value={inch} className="!bg-zinc-800" onChange={(e) => imperial(ft, e.target.value)} />
    </div>
  )
}
