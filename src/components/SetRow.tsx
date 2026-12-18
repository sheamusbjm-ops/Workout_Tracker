import { useState } from 'react'
import type { SetType, WorkoutSet } from '../db/types'
import { nextSetType, stepWeight, type PastSet } from '../logic/prefill'
import { fmtWeight } from '../format'
import { highRepWarning, rpeMeaning, RPE_VALUES } from '../logic/rpe'

const TYPE_BADGE: Record<SetType, { label: (i: number) => string; cls: string }> = {
  normal: { label: (i) => String(i + 1), cls: 'bg-slate-700 text-slate-100' },
  warmup: { label: () => 'W', cls: 'bg-amber-500 text-slate-950' },
  drop: { label: () => 'D', cls: 'bg-purple-500 text-white' },
  failure: { label: () => 'F', cls: 'bg-red-500 text-white' },
}

function NumberCell({ value, onCommit, step, decimal, label, placeholder }: {
  value: number | null; onCommit: (v: number | null) => void; step: number; decimal: boolean; label: string; placeholder: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? (value === null ? '' : fmtWeight(value))
  const commit = () => {
    if (draft === null) return
    const n = decimal ? parseFloat(draft.replace(',', '.')) : parseInt(draft, 10)
    onCommit(draft.trim() === '' || !Number.isFinite(n) ? null : Math.max(0, n))
    setDraft(null)
  }
  return (
    <div className="flex items-stretch overflow-hidden rounded-lg bg-slate-800">
      <button type="button" aria-label={`decrease ${label}`} className="w-9 text-xl text-slate-300 active:bg-slate-700"
        onClick={() => onCommit(decimal ? stepWeight(value, -step) : Math.max(0, (value ?? 0) - step))}>−</button>
      <input aria-label={label} inputMode={decimal ? 'decimal' : 'numeric'} placeholder={placeholder}
        className="h-12 w-full min-w-0 bg-transparent text-center text-lg tabular-nums outline-none focus:bg-slate-700"
        value={shown} onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
      <button type="button" aria-label={`increase ${label}`} className="w-9 text-xl text-slate-300 active:bg-slate-700"
        onClick={() => onCommit(decimal ? stepWeight(value, step) : (value ?? 0) + step)}>+</button>
    </div>
  )
}

export function SetRow({ set, prev, weightStep, repLimit, increment, assisted = false, onChange, onToggleComplete, onRemove }: {
  set: WorkoutSet
  prev: PastSet | undefined
  weightStep: number
  repLimit: number
  /** progression increment for this exercise, used in the high-rep warning */
  increment: number
  /** weight means assistance: warn to lower it instead */
  assisted?: boolean
  onChange: (c: Partial<WorkoutSet>) => void
  onToggleComplete: () => void
  onRemove: () => void
}) {
  const [rpeOpen, setRpeOpen] = useState(false)
  const badge = TYPE_BADGE[set.type]
  const warning = highRepWarning(set, repLimit, increment)
  const differsFromPrev = prev && (prev.weight !== set.weight || prev.reps !== set.reps)
  return (
    <li className={`rounded-xl p-1.5 ${set.completed ? 'bg-green-900/40' : ''}`}>
      <div className="grid grid-cols-[2.5rem_1fr_1fr_3rem] items-center gap-1.5">
        <button type="button" aria-label={`Set type ${set.type}, tap to change`}
          className={`h-12 rounded-lg text-sm font-bold ${badge.cls}`}
          onClick={() => onChange({ type: nextSetType(set.type) })}>
          {badge.label(set.set_index)}
        </button>
        <NumberCell label={`weight ${set.unit}`} placeholder={set.unit} decimal step={weightStep}
          value={set.weight} onCommit={(weight) => onChange({ weight })} />
        <NumberCell label="reps" placeholder="reps" decimal={false} step={1}
          value={set.reps} onCommit={(reps) => onChange({ reps })} />
        <button type="button" aria-label={set.completed ? 'Mark set not done' : 'Complete set'} aria-pressed={set.completed}
          className={`h-12 rounded-lg text-xl font-bold ${set.completed ? 'bg-green-500 text-slate-950' : 'bg-slate-700 text-slate-400'}`}
          onClick={onToggleComplete}>✓</button>
      </div>
      <div className="flex items-center justify-between px-1 pt-0.5 text-xs text-slate-400">
        {prev ? (
          <button type="button" className="py-1 text-left disabled:opacity-60" disabled={!differsFromPrev}
            onClick={() => onChange({ weight: prev.weight, reps: prev.reps })}>
            Last: {fmtWeight(prev.weight)}{prev.weight !== null ? ` ${prev.unit}` : ''} × {prev.reps ?? '–'}
            {differsFromPrev && <span className="ml-1 text-green-400">↺ same as last</span>}
          </button>
        ) : <span>New</span>}
        <span className="flex items-center">
          <button type="button" aria-expanded={rpeOpen} onClick={() => setRpeOpen(!rpeOpen)}
            className={`rounded-md px-2 py-1 ${set.rpe !== null ? 'bg-sky-600 text-white' : ''}`}>
            RPE {set.rpe ?? '–'}
          </button>
          <button type="button" className="px-2 py-1" onClick={onRemove} aria-label="Remove set">Remove</button>
        </span>
      </div>
      {rpeOpen && (
        <div className="px-1 pb-1">
          <div className="flex flex-wrap gap-1" role="group" aria-label="RPE">
            {RPE_VALUES.map((v) => (
              <button key={v} type="button" aria-pressed={set.rpe === v}
                className={`h-10 min-w-10 rounded-lg px-2 text-sm tabular-nums ${set.rpe === v ? 'bg-sky-500 text-slate-950' : 'bg-slate-700'}`}
                onClick={() => { onChange({ rpe: v }); setRpeOpen(false) }}>{v}</button>
            ))}
            <button type="button" className="h-10 rounded-lg bg-slate-800 px-3 text-sm"
              onClick={() => { onChange({ rpe: null }); setRpeOpen(false) }}>Clear</button>
          </div>
          <p className="pt-1 text-xs text-slate-400">
            {set.rpe !== null ? `RPE ${set.rpe}: ${rpeMeaning(set.rpe)}` : 'How hard was it? 10 = nothing left, 8 = 2 reps left.'}
          </p>
        </div>
      )}
      {warning && (
        <p role="alert" className="mx-1 mb-1 rounded-lg bg-amber-500/15 px-2 py-1.5 text-sm text-amber-300">
          ⚠️ {warning.reps} reps is above {warning.limit}. {assisted ? 'Use less assistance' : 'Increase the weight'}
          {warning.suggestedWeight !== null && <> ({assisted ? 'about' : 'try'} <strong>{fmtWeight(warning.suggestedWeight)} {set.unit}</strong>)</>} and
          aim for fewer reps.
        </p>
      )}
    </li>
  )
}
