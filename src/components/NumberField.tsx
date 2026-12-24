import { useRef, useState } from 'react'
import { fmtWeight } from '../format'
import { stepWeight } from '../logic/prefill'

/** Keyboards on phones don't always close on a button tap. This saves what is being typed first. */
export function commitTyping() {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}

/** Big editable number with minus and plus. Tap the number to type it. */
export function NumberField({ label, value, step, decimal, placeholder, onCommit }: {
  label: string; value: number | null; step: number; decimal: boolean; placeholder: string; onCommit: (v: number | null) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  // What was last entered here, shown until the parent remounts the field: quick taps must not wait for storage.
  const [entered, setEntered] = useState<{ v: number | null } | null>(null)
  const latest = useRef<{ v: number | null } | null>(null)
  const current = entered ? entered.v : value

  const put = (v: number | null) => { latest.current = { v }; setEntered({ v }); onCommit(v) }
  const parse = (text: string) => {
    const n = decimal ? parseFloat(text.replace(',', '.')) : parseInt(text, 10)
    return text.trim() === '' || !Number.isFinite(n) ? null : Math.max(0, n)
  }
  const commit = () => { if (draft !== null) { put(parse(draft)); setDraft(null) } }
  const nudge = (d: number) => {
    const from = draft !== null ? parse(draft) : latest.current ? latest.current.v : value
    setDraft(null)
    put(decimal ? stepWeight(from, d) : Math.max(0, (from ?? 0) + d))
  }

  const button = 'flex h-14 w-11 shrink-0 items-center justify-center text-2xl active:brightness-125'
  return (
    <div className="min-w-0">
      <span className="block pb-1 text-center text-sm text-dim">{label}</span>
      <div className="flex items-center overflow-hidden rounded-xl bg-raised focus-within:ring-2 focus-within:ring-soft">
        <button type="button" aria-label={`Less ${label}`} className={button} onClick={() => nudge(-step)}>−</button>
        <input aria-label={label} inputMode={decimal ? 'decimal' : 'numeric'} enterKeyHint="done" placeholder={placeholder} autoComplete="off"
          className="h-14 w-full min-w-0 bg-transparent text-center text-[1.75rem] font-semibold tabular-nums outline-none placeholder:font-normal placeholder:text-dim"
          value={draft ?? (current === null ? '' : fmtWeight(current))}
          onFocus={(e) => e.target.select()} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
        <button type="button" aria-label={`More ${label}`} className={button} onClick={() => nudge(step)}>+</button>
      </div>
    </div>
  )
}
