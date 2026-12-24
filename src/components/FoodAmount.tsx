import { useState } from 'react'
import { archiveFood } from '../db/nutrition'
import type { Serving } from '../db/types'
import type { FoodItem } from '../logic/commonFoods'
import { parseAmount, portion, servingChoices } from '../logic/macros'
import { Button } from './ui'
import { selectOnTap } from './selectOnTap'

export function OffCredit() {
  return (
    <p className="mt-3 text-xs text-dim">
      Data from <a className="underline underline-offset-2" href="https://openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a>, under the{' '}
      <a className="underline underline-offset-2" href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">Open Database License</a>.
      Volunteers enter it, so check it against the label.
    </p>
  )
}

/** Pick a serving and how many of it. */
export function FoodAmount({ view, action, onLog, onRemoved }: {
  view: { food: FoodItem; quantity?: number; label?: string }; action: string
  onLog: (f: FoodItem, s: Serving, q: number) => Promise<void> | void; onRemoved?: () => void
}) {
  const { food } = view
  const choices = servingChoices(food)
  const [serving, setServing] = useState(() => choices.find((c) => c.label === view.label) ?? choices[0])
  const [text, setText] = useState(() => String(view.quantity && serving.label === view.label ? view.quantity : serving.label === 'g' ? 100 : 1))
  const [busy, setBusy] = useState(false)
  const quantity = parseAmount(text)
  const ok = quantity !== null && quantity > 0
  const m = portion(food, serving, quantity ?? 0)
  const step = serving.label === 'g' ? 10 : 0.5
  const nudge = (d: number) => setText(String(Math.max(step, Math.round(((quantity ?? 0) + d) * 100) / 100)))

  return (
    <div>
      <h2 className="text-2xl font-bold">{food.name}</h2>
      {food.brand && <p className="text-dim">{food.brand}</p>}
      <div role="group" aria-label="Serving" className="mt-4 flex flex-wrap gap-2">
        {choices.map((c) => (
          <button key={c.label} type="button" aria-pressed={c === serving}
            className={`min-h-11 rounded-xl px-4 ${c === serving ? 'bg-soft font-medium text-ink' : 'bg-control'}`}
            onClick={() => { setServing(c); setText(c.label === 'g' ? '100' : '1') }}>
            {c.label === 'g' ? 'Grams' : c.label}
          </button>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-2">
        <button type="button" aria-label="Less" className="h-14 w-14 rounded-xl bg-control text-2xl active:bg-line" onClick={() => nudge(-step)}>−</button>
        <input inputMode="decimal" aria-label={serving.label === 'g' ? 'Grams' : 'How many servings'} value={text} onChange={(e) => setText(e.target.value)} {...selectOnTap}
          className="h-14 min-w-0 flex-1 rounded-xl bg-raised text-center text-2xl font-semibold tabular-nums outline-none focus:ring-2 focus:ring-dim" />
        <button type="button" aria-label="More" className="h-14 w-14 rounded-xl bg-control text-2xl active:bg-line" onClick={() => nudge(step)}>+</button>
      </div>
      <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
        {([['Calories', Math.round(m.kcal)], ['Protein', `${Math.round(m.protein_g)} g`], ['Carbs', `${Math.round(m.carbs_g)} g`], ['Fat', `${Math.round(m.fat_g)} g`]] as const).map(([k, v]) => (
          <div key={k} className="flex flex-col-reverse rounded-xl bg-raised py-3"><dt className="text-xs text-dim">{k}</dt><dd className="text-lg font-semibold tabular-nums">{v}</dd></div>
        ))}
      </dl>
      <Button variant="primary" className="mt-4 min-h-14 w-full text-lg" disabled={!ok || busy}
        onClick={async () => { if (!ok) return; setBusy(true); await onLog(food, serving, quantity) }}>{action}</Button>
      {food.source === 'off' && <OffCredit />}
      {onRemoved && food.ref?.startsWith('food:') && (
        <button type="button" className="mt-4 min-h-11 w-full text-sm text-dim"
          onClick={async () => { if (confirm(`Remove ${food.name} from your foods? Days you already logged stay as they are.`)) { await archiveFood(food.ref!); onRemoved() } }}>
          Remove from my foods
        </button>
      )}
    </div>
  )
}
