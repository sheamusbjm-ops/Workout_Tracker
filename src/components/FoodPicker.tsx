import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { isBarcode, lookupBarcode, type LookupResult } from '../db/foodLookup'
import { addEntry, archiveFood, ownFoods, resolveFood, saveFood, usualFoods } from '../db/nutrition'
import { setSetting, useSettings } from '../db/settings'
import type { FoodEntry, Meal, Serving } from '../db/types'
import { COMMON_FOODS, loadUsdaFoods, searchFoods, type FoodItem } from '../logic/commonFoods'
import { fmtAmount, mealLabel, parseAmount, portion, servingChoices } from '../logic/macros'
import { Button, Label, TextInput } from './ui'

type View = { at: 'list' } | { at: 'amount'; food: FoodItem; quantity?: number; label?: string } | { at: 'create'; name: string } | { at: 'quick' }

/** Full-screen sheet for logging into one meal. Stays open so a whole meal can go in at once. */
export function FoodPicker({ profileId, day, meal, onClose }: {
  profileId: number; day: string; meal: Meal; onClose: () => void
}) {
  const [view, setView] = useState<View>({ at: 'list' })
  const [q, setQ] = useState('')
  const [added, setAdded] = useState<string[]>([])

  async function log(food: FoodItem, serving: Serving, quantity: number) {
    const saved = food.ref ? food : await saveFood(food)
    await addEntry({ profile_id: profileId, day, meal, food_ref: saved.ref, name: food.name, quantity, serving_label: serving.label, ...portion(food, serving, quantity) })
    setAdded((a) => [...a, food.name]); setQ(''); setView({ at: 'list' })
  }
  async function again(e: FoodEntry) {
    const { id: _id, logged_at: _at, ...rest } = e
    await addEntry({ ...rest, day, meal })
    setAdded((a) => [...a, e.name])
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={`Add to ${mealLabel(meal)}`} className="fixed inset-0 z-20 flex flex-col bg-zinc-950 pt-safe">
      <div className="mx-auto flex w-full max-w-xl items-center justify-between px-4 pt-3">
        {view.at === 'list'
          ? <h2 className="text-xl font-bold">Add to {mealLabel(meal).toLowerCase()}</h2>
          : <button type="button" className="min-h-11 text-amber-200" onClick={() => setView({ at: 'list' })}>‹ Back</button>}
        <Button variant={added.length ? 'primary' : 'ghost'} onClick={onClose}>{added.length ? 'Done' : 'Cancel'}</Button>
      </div>
      <div className="mx-auto min-h-0 w-full max-w-xl flex-1 overflow-y-auto px-4 pb-8 pt-3">
        {view.at === 'list' && (
          <FoodList profileId={profileId} day={day} meal={meal} q={q} setQ={setQ}
            onAgain={again} onPick={setView} />
        )}
        {view.at === 'amount' && <Amount key={view.food.name} view={view} meal={meal} onLog={log} onRemoved={() => setView({ at: 'list' })} />}
        {view.at === 'create' && <Create name={view.name} onSaved={(food) => setView({ at: 'amount', food })} />}
        {view.at === 'quick' && (
          <Quick meal={meal} onAdd={async (name, m) => {
            await addEntry({ profile_id: profileId, day, meal, food_ref: null, name, quantity: 1, serving_label: '1 serving', ...m })
            setAdded((a) => [...a, name]); setView({ at: 'list' })
          }} />
        )}
      </div>
      {added.length > 0 && view.at === 'list' && (
        <div className="border-t border-zinc-800 bg-zinc-900 pb-safe">
          <p role="status" className="px-4 py-3 text-center text-sm text-zinc-200">Added {added[added.length - 1]}{added.length > 1 && ` and ${added.length - 1} more`}</p>
        </div>
      )}
    </div>
  )
}

function FoodList({ profileId, day, meal, q, setQ, onAgain, onPick }: {
  profileId: number; day: string; meal: Meal; q: string; setQ: (q: string) => void
  onAgain: (e: FoodEntry) => void; onPick: (v: View) => void
}) {
  const own = useLiveQuery(() => ownFoods(), [])
  const usual = useLiveQuery(() => usualFoods(profileId, meal, day), [profileId, meal, day])
  const searching = q.trim() !== ''
  const barcode = isBarcode(q)
  const results = useMemo(() => barcode ? (own ?? []).filter((f) => f.barcode === q.trim()) : searchFoods([...(own ?? []), ...COMMON_FOODS], q), [own, q, barcode])
  const [usda, setUsda] = useState<readonly FoodItem[]>([])
  useEffect(() => { if (searching) loadUsdaFoods().then(setUsda, () => {}) }, [searching])
  const more = useMemo(() => (q.trim().length < 3 || barcode ? [] : searchFoods(usda, q).slice(0, 40)), [usda, q, barcode])
  const line = (kcal: number, protein: number) => `${Math.round(kcal)} cal · ${Math.round(protein)} g protein`
  const row = (f: FoodItem) => {
    const s = servingChoices(f)[0]
    const plain = s.label === 'g' || f.source === 'usda'
    return <FoodRow key={f.ref} food={f} note={`${plain ? '100 g' : s.label} · ${plain ? line(f.kcal, f.protein_g) : line(portion(f, s, 1).kcal, portion(f, s, 1).protein_g)}`} onClick={() => onPick({ at: 'amount', food: f })} />
  }

  return (
    <>
      <TextInput enterKeyHint="search" placeholder="Search foods or type a barcode" aria-label="Search foods" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button onClick={() => onPick({ at: 'create', name: q.trim() })}>New food</Button>
        <Button onClick={() => onPick({ at: 'quick' })}>Quick add</Button>
      </div>

      {!searching && usual && usual.length > 0 && (
        <Section title="Your usuals">
          {usual.map((e) => (
            <li key={e.id} className="flex items-center border-b border-zinc-900">
              <button type="button" className="min-h-14 min-w-0 flex-1 py-2 text-left" onClick={async () => {
                const food = await resolveFood(e.food_ref)
                if (food) onPick({ at: 'amount', food, quantity: e.quantity, label: e.serving_label })
                else onAgain(e)
              }}>
                <span className="block truncate">{e.name}</span>
                <span className="block truncate text-sm text-zinc-400">{fmtAmount(e.quantity, e.serving_label)} · {line(e.kcal, e.protein_g)}</span>
              </button>
              <button type="button" aria-label={`Add ${e.name}, ${fmtAmount(e.quantity, e.serving_label)}`} onClick={() => onAgain(e)}
                className="ml-3 h-11 w-11 shrink-0 rounded-full bg-zinc-100 text-2xl leading-none text-zinc-950 active:bg-zinc-300">+</button>
            </li>
          ))}
        </Section>
      )}

      {(searching ? results.length > 0 : true) && (
        <Section title={searching ? 'Best matches' : 'Common foods'}>
          {(searching ? results.slice(0, 40) : COMMON_FOODS.slice(0, 30)).map(row)}
        </Section>
      )}
      {more.length > 0 && <Section title="More from the USDA list">{more.map(row)}</Section>}
      {searching && !barcode && results.length === 0 && more.length === 0 && (
        <p className="mt-4 text-zinc-300">No match for “{q.trim()}”. For a packaged food, type the number under its barcode, or copy the label with New food.</p>
      )}
      {barcode && results.length === 0 && <Online key={q.trim()} code={q.trim()} line={line} onPick={(food) => onPick({ at: 'amount', food })} />}
    </>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="text-sm font-medium text-zinc-400">{title}</h3>
      <ul>{children}</ul>
    </section>
  )
}

function FoodRow({ food, note, onClick }: { food: FoodItem; note: string; onClick: () => void }) {
  return (
    <li className="border-b border-zinc-900">
      <button type="button" className="min-h-14 w-full py-2 text-left" onClick={onClick}>
        <span className="block truncate">{food.name}{food.brand && <span className="text-zinc-400"> · {food.brand}</span>}</span>
        <span className="block truncate text-sm text-zinc-400">{note}</span>
      </button>
    </li>
  )
}

const LOOKUP_ERRORS = {
  offline: 'You’re offline. Everything else on this screen still works.',
  busy: 'Too many lookups in a row. Wait a minute, then try again.',
  failed: 'Open Food Facts didn’t answer. Try again later, or make the food by hand.',
}

function Online({ code, line, onPick }: { code: string; line: (kcal: number, protein: number) => string; onPick: (f: FoodItem) => void }) {
  const { onlineFoodSearch: allowed } = useSettings()
  const [state, setState] = useState<LookupResult | 'idle' | 'loading'>('idle')
  const run = async () => { setState('loading'); setState(await lookupBarcode(code)) }

  if (!allowed) {
    return (
      <section className="mt-6 rounded-2xl bg-zinc-900 p-4">
        <h3 className="font-medium">Look up this barcode online?</h3>
        <p className="mt-1 text-sm text-zinc-300">
          This sends the barcode and your internet address to Open Food Facts, a free public food database.
          It never includes your food log, profile or workouts. Nothing is sent until you tap the button, and you can turn this off in Food targets.
        </p>
        <Button className="mt-3 w-full" onClick={async () => { await setSetting('onlineFoodSearch', true); await run() }}>Allow and look up</Button>
      </section>
    )
  }
  return (
    <section className="mt-6" aria-live="polite">
      {(state === 'idle' || state === 'loading') && (
        <Button className="w-full" disabled={state === 'loading'} onClick={run}>{state === 'loading' ? 'Looking it up…' : 'Look up this barcode online'}</Button>
      )}
      {typeof state === 'object' && !state.ok && (
        <><p className="text-zinc-300">{LOOKUP_ERRORS[state.reason]}</p><Button className="mt-2 w-full" onClick={run}>Try again</Button></>
      )}
      {typeof state === 'object' && state.ok && (state.food
        ? <><ul><FoodRow food={state.food} note={`100 g · ${line(state.food.kcal, state.food.protein_g)}`} onClick={() => state.food && onPick(state.food)} /></ul><OffCredit /></>
        : <p className="text-zinc-300">No full nutrition facts for that barcode. Copy the label with New food, and it’ll be saved under this barcode.</p>)}
    </section>
  )
}

function OffCredit() {
  return (
    <p className="mt-3 text-xs text-zinc-400">
      Data from <a className="text-amber-200" href="https://openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a>, under the{' '}
      <a className="text-amber-200" href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">Open Database License</a>.
      Volunteers enter it, so check it against the label.
    </p>
  )
}

function Amount({ view, meal, onLog, onRemoved }: {
  view: Extract<View, { at: 'amount' }>; meal: Meal; onLog: (f: FoodItem, s: Serving, q: number) => Promise<void>; onRemoved: () => void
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
      {food.brand && <p className="text-zinc-400">{food.brand}</p>}
      <div role="group" aria-label="Serving" className="mt-4 flex flex-wrap gap-2">
        {choices.map((c) => (
          <button key={c.label} type="button" aria-pressed={c === serving}
            className={`min-h-11 rounded-xl px-4 ${c === serving ? 'bg-zinc-100 font-medium text-zinc-950' : 'bg-zinc-800'}`}
            onClick={() => { setServing(c); setText(c.label === 'g' ? '100' : '1') }}>
            {c.label === 'g' ? 'Grams' : c.label}
          </button>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-2">
        <button type="button" aria-label="Less" className="h-14 w-14 rounded-xl bg-zinc-800 text-2xl active:bg-zinc-700" onClick={() => nudge(-step)}>−</button>
        <input inputMode="decimal" aria-label={serving.label === 'g' ? 'Grams' : 'How many servings'} value={text} onChange={(e) => setText(e.target.value)} onFocus={(e) => e.target.select()}
          className="h-14 min-w-0 flex-1 rounded-xl bg-zinc-900 text-center text-2xl font-semibold tabular-nums outline-none focus:ring-2 focus:ring-zinc-400" />
        <button type="button" aria-label="More" className="h-14 w-14 rounded-xl bg-zinc-800 text-2xl active:bg-zinc-700" onClick={() => nudge(step)}>+</button>
      </div>
      <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
        {([['Calories', Math.round(m.kcal)], ['Protein', `${Math.round(m.protein_g)} g`], ['Carbs', `${Math.round(m.carbs_g)} g`], ['Fat', `${Math.round(m.fat_g)} g`]] as const).map(([k, v]) => (
          <div key={k} className="flex flex-col-reverse rounded-xl bg-zinc-900 py-3"><dt className="text-xs text-zinc-400">{k}</dt><dd className="text-lg font-semibold tabular-nums">{v}</dd></div>
        ))}
      </dl>
      <Button variant="primary" className="mt-4 min-h-14 w-full text-lg" disabled={!ok || busy}
        onClick={async () => { if (!ok) return; setBusy(true); await onLog(food, serving, quantity) }}>Add to {mealLabel(meal).toLowerCase()}</Button>
      {food.source === 'off' && <OffCredit />}
      {food.ref?.startsWith('food:') && (
        <button type="button" className="mt-4 min-h-11 w-full text-sm text-zinc-400"
          onClick={async () => { if (confirm(`Remove ${food.name} from your foods? Days you already logged stay as they are.`)) { await archiveFood(food.ref!); onRemoved() } }}>
          Remove from my foods
        </button>
      )}
    </div>
  )
}

const MACRO_FIELDS = [['kcal', 'Calories'], ['protein_g', 'Protein (g)'], ['carbs_g', 'Carbs (g)'], ['fat_g', 'Fat (g)']] as const
type MacroText = Record<(typeof MACRO_FIELDS)[number][0], string>
const BLANK: MacroText = { kcal: '', protein_g: '', carbs_g: '', fat_g: '' }

/** Calories are required; blank macros count as 0. null = something isn't a number. */
function readMacros(t: MacroText) {
  const get = (s: string) => (s.trim() === '' ? 0 : parseAmount(s))
  const kcal = parseAmount(t.kcal), protein_g = get(t.protein_g), carbs_g = get(t.carbs_g), fat_g = get(t.fat_g)
  return kcal === null || protein_g === null || carbs_g === null || fat_g === null ? null : { kcal, protein_g, carbs_g, fat_g }
}

function MacroInputs({ value, onChange }: { value: MacroText; onChange: (t: MacroText) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {MACRO_FIELDS.map(([k, label]) => (
        <label key={k}><Label>{label}</Label>
          <TextInput inputMode="decimal" value={value[k]} onChange={(e) => onChange({ ...value, [k]: e.target.value })} /></label>
      ))}
    </div>
  )
}

function Create({ name: initial, onSaved }: { name: string; onSaved: (f: FoodItem) => void }) {
  const barcode = /^\d{8,14}$/.test(initial) ? initial : null
  const [name, setName] = useState(barcode ? '' : initial)
  const [brand, setBrand] = useState('')
  const [serving, setServing] = useState('')
  const [grams, setGrams] = useState('')
  const [macros, setMacros] = useState(BLANK)
  const m = readMacros(macros)
  const g = grams.trim() === '' ? null : parseAmount(grams)
  const badGrams = grams.trim() !== '' && !g
  return (
    <div className="space-y-3">
      <h2 className="text-2xl font-bold">New food</h2>
      <p className="text-sm text-zinc-400">Copy the numbers for one serving from the label. It’s saved on this phone for next time.</p>
      <label className="block"><Label>Name</Label><TextInput value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="block"><Label>Brand (optional)</Label><TextInput value={brand} onChange={(e) => setBrand(e.target.value)} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label><Label>One serving is</Label><TextInput placeholder="1 bar" value={serving} onChange={(e) => setServing(e.target.value)} /></label>
        <label><Label>Grams (optional)</Label><TextInput inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} /></label>
      </div>
      <MacroInputs value={macros} onChange={setMacros} />
      <Button variant="primary" className="min-h-14 w-full" disabled={!name.trim() || !m || badGrams} onClick={async () => {
        if (!m) return
        onSaved(await saveFood({ name, brand, source: 'custom', barcode, base_grams: g, servings: [{ label: serving.trim() || '1 serving', grams: g }], ...m }))
      }}>Save and choose amount</Button>
    </div>
  )
}

function Quick({ meal, onAdd }: { meal: Meal; onAdd: (name: string, m: NonNullable<ReturnType<typeof readMacros>>) => Promise<void> }) {
  const [name, setName] = useState('')
  const [macros, setMacros] = useState(BLANK)
  const m = readMacros(macros)
  return (
    <div className="space-y-3">
      <h2 className="text-2xl font-bold">Quick add</h2>
      <p className="text-sm text-zinc-400">For a meal out or a rough guess. Only calories are needed.</p>
      <MacroInputs value={macros} onChange={setMacros} />
      <label className="block"><Label>Name (optional)</Label><TextInput placeholder="Dinner out" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <Button variant="primary" className="min-h-14 w-full" disabled={!m} onClick={() => m && onAdd(name.trim() || 'Quick add', m)}>Add to {mealLabel(meal).toLowerCase()}</Button>
    </div>
  )
}
