import { useMemo, useRef, useState } from 'react'
import { addEntries, ownFoods, usualFoods } from '../db/nutrition'
import type { Meal } from '../db/types'
import { COMMON_FOODS, loadUsdaFoods, searchFoods, type FoodItem } from '../logic/commonFoods'
import { fmtAmount, mealLabel, MEALS, portion, servingChoices, sumMacros } from '../logic/macros'
import { mealNamed, mealSources, readMeal, savedRef, type MealItem, type MealSources } from '../logic/mealText'
import { plural } from '../format'
import { FoodAmount } from './FoodAmount'
import { Button, TextInput } from './ui'
import { useOnce } from './useOnce'

type Row = MealItem & { key: number }

/** Type or dictate a meal, check what SHEA understood, then add it. Read on the phone; nothing is sent. */
export function DescribeMeal({ profileId, day, meal: opened, onAdded }: {
  profileId: number; day: string; meal: Meal; onAdded: (ids: number[], text: string) => void
}) {
  const [text, setText] = useState('')
  const [sources, setSources] = useState<MealSources | null>(null)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [meal, setMeal] = useState(opened)
  const [editing, setEditing] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const nextKey = useRef(0)
  const once = useOnce()

  const read = async () => {
    setBusy(true)
    try {
      const [own, usual, usda] = await Promise.all([ownFoods(), usualFoods(profileId, opened, day, 300), loadUsdaFoods().catch((): readonly FoodItem[] => [])])
      const s = mealSources(own, usual, COMMON_FOODS, usda)
      setSources(s)
      setRows(readMeal(text, s).map((r) => ({ ...r, key: nextKey.current++ })))
      setMeal(mealNamed(text) ?? opened)
    } finally { setBusy(false) }
  }

  const row = rows?.find((r) => r.key === editing)
  if (row && sources) {
    return <Edit row={row} sources={sources} onCancel={() => setEditing(null)}
      onRemove={() => { setRows(rows!.filter((r) => r !== row)); setEditing(null) }}
      onSave={(food, serving, quantity) => { setRows(rows!.map((r) => (r === row ? { ...r, food, serving, quantity, check: null } : r))); setEditing(null) }} />
  }

  if (!rows) {
    return (
      <form onSubmit={(e) => { e.preventDefault(); void read() }}>
        <h2 className="text-2xl font-bold">What did you eat?</h2>
        <textarea autoFocus aria-label="Your meal" rows={4} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} placeholder="Two eggs, toast with butter and a banana"
          className="mt-3 w-full rounded-xl bg-raised p-4 text-lg outline-none placeholder:text-dim focus:ring-2 focus:ring-dim" />
        <p className="mt-2 text-sm text-dim">To say it, tap the microphone on your keyboard. SHEA reads the text on this phone and doesn’t send it anywhere.</p>
        <Button type="submit" variant="primary" className="mt-4 min-h-14 w-full text-lg" disabled={busy || text.trim() === ''}>Find the foods</Button>
      </form>
    )
  }

  const ready = rows.filter((r) => r.food !== null && r.check !== 'food')
  const open = rows.length - ready.length
  const total = sumMacros(ready.map((r) => portion(r.food!, r.serving, r.quantity)))
  const add = () => once('describe', async () => {
    const ids = await addEntries(ready.map((r) => ({
      profile_id: profileId, day, meal, food_ref: savedRef(r.food!), name: r.food!.name, quantity: r.quantity, serving_label: r.serving.label, ...portion(r.food!, r.serving, r.quantity),
    })))
    onAdded(ids, `${plural(ready.length, 'food')} to ${mealLabel(meal).toLowerCase()}`)
  })

  return (
    <div>
      <h2 className="text-2xl font-bold">{rows.length ? 'Is this right?' : 'I didn’t find any food in that'}</h2>
      <p className="mt-1 text-soft">{rows.length ? 'Nothing is saved yet. Tap a food to change it.' : 'Try it like this: two eggs, a slice of toast and a banana.'}</p>
      <ul className="mt-3">
        {rows.map((r) => (
          <li key={r.key} className="border-b border-line">
            <button type="button" className="flex min-h-16 w-full items-center gap-3 py-2 text-left" onClick={() => setEditing(r.key)}>
              <span className="min-w-0 flex-1">
                <span className="block">{r.food && r.check !== 'food' ? r.food.name : `“${r.said}”`}</span>
                <span className="block text-sm text-dim">
                  {!r.food ? 'I don’t know this one. Tap to pick a food.'
                    : r.check === 'food' ? `Closest match: ${r.food.name}. Tap to check it.`
                    : `${fmtAmount(r.quantity, r.serving.label)}${r.check === 'amount' ? ', my guess' : ''}`}
                </span>
              </span>
              {r.food && r.check !== 'food'
                ? <span className="shrink-0 tabular-nums">{Math.round(portion(r.food, r.serving, r.quantity).kcal)} <span className="text-sm text-dim">cal</span></span>
                : <span className="shrink-0 rounded-lg bg-control px-3 py-1.5 text-sm font-medium">Check</span>}
            </button>
          </li>
        ))}
      </ul>
      {rows.length > 0 && <>
        <div role="group" aria-label="Meal" className="mt-4 grid grid-cols-4 gap-1.5">
          {MEALS.map((x) => (
            <button key={x.id} type="button" aria-pressed={x.id === meal} onClick={() => setMeal(x.id)}
              className={`min-h-11 rounded-lg text-sm ${x.id === meal ? 'bg-soft font-medium text-ink' : 'bg-control'}`}>{x.label}</button>
          ))}
        </div>
        {ready.length > 0 && <p className="mt-4 tabular-nums text-soft">{Math.round(total.kcal).toLocaleString()} calories · {Math.round(total.protein_g)} g protein</p>}
        {open > 0 && <p className="mt-1 text-sm text-dim">{open === 1 ? 'One food still needs a check, so it won’t be added.' : `${open} foods still need a check, so they won’t be added.`}</p>}
        <Button variant="primary" className="mt-3 min-h-14 w-full text-lg" disabled={ready.length === 0} onClick={add}>
          {ready.length === 0 ? 'Check a food to add it' : `Add ${plural(ready.length, 'food')} to ${mealLabel(meal).toLowerCase()}`}
        </Button>
      </>}
      <Button className="mt-2 w-full" onClick={() => setRows(null)}>Change the text</Button>
    </div>
  )
}

function Edit({ row, sources, onSave, onRemove, onCancel }: {
  row: Row; sources: MealSources; onSave: (f: FoodItem, s: MealItem['serving'], q: number) => void; onRemove: () => void; onCancel: () => void
}) {
  const [food, setFood] = useState(row.food)
  const [q, setQ] = useState('')
  const found = useMemo(() => {
    if (q.trim() === '') return [...(row.food ? [row.food] : []), ...row.others].filter((f) => f.ref !== food?.ref)
    return [...searchFoods([...sources.own, ...sources.common], q).slice(0, 20), ...(q.trim().length < 3 ? [] : searchFoods(sources.usda, q).slice(0, 30))]
  }, [q, row, food, sources])
  const same = food?.ref === row.food?.ref
  return (
    <div>
      <p className="mb-2 text-sm text-dim">You said “{row.said}”</p>
      {food?.source === 'usda' && same && row.check === 'food' && row.quantity === 100 && <p className="mb-2 text-sm text-soft">I don’t know how much yours weighed, so this starts at 100 g. Set it to what you ate.</p>}
      {food && <FoodAmount key={food.ref} view={same ? { food, quantity: row.quantity, label: row.serving.label } : { food }} action="Use this" onLog={onSave} />}
      <h3 className="mt-6 font-semibold">{food ? 'Not the right food?' : 'Pick the food'}</h3>
      <TextInput className="mt-2" enterKeyHint="search" placeholder="Search foods" aria-label="Search foods" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul>
        {found.map((f) => {
          const s = servingChoices(f)[0], per100 = s.label === 'g' || f.source === 'usda'
          return (
            <li key={f.ref} className="border-b border-line">
              <button type="button" className="min-h-14 w-full py-2 text-left" onClick={() => { setFood(f); setQ(''); document.querySelector('[role=dialog] .overflow-y-auto')?.scrollTo(0, 0) }}>
                <span className="block">{f.name}{f.brand && <span className="text-dim"> · {f.brand}</span>}</span>
                <span className="block text-sm text-dim">{per100 ? '100 g' : s.label} · {Math.round(per100 ? portion(f, { label: 'g', grams: 1 }, 100).kcal : portion(f, s, 1).kcal)} cal</span>
              </button>
            </li>
          )
        })}
      </ul>
      {q.trim() !== '' && found.length === 0 && <p className="mt-3 text-soft">No match for “{q.trim()}”. You can leave it out here and add it with New food or Quick add.</p>}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button onClick={onRemove}>Leave it out</Button>
        <Button onClick={onCancel}>Back to the list</Button>
      </div>
    </div>
  )
}
