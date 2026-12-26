import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { isBarcode, lookupBarcode, type LookupResult } from '../db/foodLookup'
import { addEntry, deleteEntries, ownFoods, resolveFood, saveFood, usualFoods } from '../db/nutrition'
import { getSettings, setSetting } from '../db/settings'
import type { FoodEntry, Macros, Meal, Serving } from '../db/types'
import { COMMON_FOODS, loadUsdaFoods, searchFoods, type FoodItem } from '../logic/commonFoods'
import { normalizeBarcode } from '../logic/barcode'
import { fmtAmount, macroText, mealLabel, portion, readMacros, servingChoices } from '../logic/macros'
import { DescribeMeal } from './DescribeMeal'
import { FoodAmount, OffCredit } from './FoodAmount'
import { FoodForm, MacroInputs } from './FoodForm'
import { ScanButton } from './ScanButton'
import { Button, Label, TextInput } from './ui'
import { useOnce } from './useOnce'

type View = { at: 'list' } | { at: 'amount'; food: FoodItem; quantity?: number; label?: string } | { at: 'create'; name: string; barcode: string } | { at: 'quick' } | { at: 'describe' }

/** Full-screen sheet for logging into one meal. Stays open so a whole meal can go in at once. */
export function FoodPicker({ profileId, day, meal, onClose }: {
  profileId: number; day: string; meal: Meal; onClose: () => void
}) {
  const [view, setView] = useState<View>({ at: 'list' })
  const [q, setQ] = useState('')
  /** barcode that came from the camera: look it up without another tap */
  const [scanned, setScanned] = useState<string | null>(null)
  const [added, setAdded] = useState<string[]>([])
  /** the meal just added from a sentence, for undo */
  const [described, setDescribed] = useState<{ ids: number[]; text: string } | null>(null)

  const once = useOnce()

  async function log(food: FoodItem, serving: Serving, quantity: number) {
    const saved = food.ref ? food : await saveFood(food)
    await addEntry({ profile_id: profileId, day, meal, food_ref: saved.ref, name: food.name, quantity, serving_label: serving.label, ...portion(food, serving, quantity) })
    setAdded((a) => [...a, food.name]); setQ(''); setView({ at: 'list' })
  }
  const again = (e: FoodEntry) => once(e.food_ref ?? e.name, async () => {
    const { id: _id, logged_at: _at, ...rest } = e
    await addEntry({ ...rest, day, meal })
    setAdded((a) => [...a, e.name])
  })

  return (
    <div role="dialog" aria-modal="true" aria-label={`Add to ${mealLabel(meal)}`} className="fixed inset-0 z-20 flex flex-col bg-ink pt-safe">
      <div className="mx-auto flex w-full max-w-xl items-center justify-between px-4 pt-3">
        {view.at === 'list'
          ? <h2 className="text-xl font-bold">Add to {mealLabel(meal).toLowerCase()}</h2>
          : <button type="button" className="min-h-11 text-soft" onClick={() => setView({ at: 'list' })}>‹ Back</button>}
        <Button variant={added.length ? 'secondary' : 'ghost'} onClick={onClose}>{added.length ? 'Done' : 'Cancel'}</Button>
      </div>
      <div className="mx-auto min-h-0 w-full max-w-xl flex-1 overflow-y-auto px-4 pb-8 pt-3">
        {view.at === 'list' && (
          <FoodList profileId={profileId} day={day} meal={meal} q={q} setQ={setQ} scanned={scanned}
            onScan={async (code) => {
              const mine = (await ownFoods()).find((f) => f.barcode && normalizeBarcode(f.barcode) === code)
              if (mine) setView({ at: 'amount', food: mine })
              else { setScanned(code); setQ(code) }
            }}
            onAgain={again} onPick={setView} />
        )}
        {view.at === 'amount' && <FoodAmount key={view.food.name} view={view} action={`Add to ${mealLabel(meal).toLowerCase()}`} onLog={log} onRemoved={() => setView({ at: 'list' })} />}
        {view.at === 'create' && (
          <>
            <h2 className="mb-2 text-2xl font-bold">New food</h2>
            <FoodForm name={view.name} barcode={view.barcode} submit="Save and choose amount" onSaved={(food) => setView({ at: 'amount', food })} />
          </>
        )}
        {view.at === 'describe' && (
          <DescribeMeal profileId={profileId} day={day} meal={meal} onAdded={(ids, text) => { setDescribed({ ids, text }); setAdded((a) => [...a, text]); setView({ at: 'list' }) }} />
        )}
        {view.at === 'quick' && (
          <Quick meal={meal} onAdd={(name, m) => once('quick', async () => {
            await addEntry({ profile_id: profileId, day, meal, food_ref: null, name, quantity: 1, serving_label: '1 serving', ...m })
            setAdded((a) => [...a, name]); setView({ at: 'list' })
          })} />
        )}
      </div>
      {added.length > 0 && view.at === 'list' && (
        <div className="border-t border-line bg-raised pb-safe">
          <div className="flex items-center justify-center gap-2 px-4">
            <p role="status" className="py-3 text-center text-sm text-soft">Added {added[added.length - 1]}{added.length > 1 && ` and ${added.length - 1} more`}</p>
            {described && described.text === added[added.length - 1] && (
              <button type="button" className="min-h-11 px-3 font-semibold text-soft" onClick={() => once('undo', async () => {
                await deleteEntries(described.ids); setAdded((a) => a.slice(0, -1)); setDescribed(null)
              })}>Undo</button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function FoodList({ profileId, day, meal, q, setQ, scanned, onScan, onAgain, onPick }: {
  profileId: number; day: string; meal: Meal; q: string; setQ: (q: string) => void; scanned: string | null; onScan: (code: string) => void
  onAgain: (e: FoodEntry) => void; onPick: (v: View) => void
}) {
  const own = useLiveQuery(() => ownFoods(), [])
  const usual = useLiveQuery(() => usualFoods(profileId, meal, day), [profileId, meal, day])
  const searching = q.trim() !== ''
  const barcode = isBarcode(q)
  const results = useMemo(() => barcode ? (own ?? []).filter((f) => f.barcode && normalizeBarcode(f.barcode) === normalizeBarcode(q)) : searchFoods([...(own ?? []), ...COMMON_FOODS], q), [own, q, barcode])
  const [usda, setUsda] = useState<readonly FoodItem[]>([])
  useEffect(() => { if (searching) loadUsdaFoods().then(setUsda, () => {}) }, [searching])
  const more = useMemo(() => (q.trim().length < 3 || barcode ? [] : searchFoods(usda, q).slice(0, 40)), [usda, q, barcode])
  const line = (kcal: number, protein: number) => `${Math.round(kcal)} cal · ${Math.round(protein)} g protein`
  const create = () => onPick({ at: 'create', name: barcode ? '' : q.trim(), barcode: barcode ? q.trim() : '' })
  const row = (f: FoodItem) => {
    const s = servingChoices(f)[0]
    const plain = s.label === 'g' || f.source === 'usda'
    return <FoodRow key={f.ref} food={f} note={`${plain ? '100 g' : s.label} · ${plain ? line(f.kcal, f.protein_g) : line(portion(f, s, 1).kcal, portion(f, s, 1).protein_g)}`} onClick={() => onPick({ at: 'amount', food: f })} />
  }

  return (
    <>
      <TextInput enterKeyHint="search" placeholder="Search foods or type a barcode" aria-label="Search foods" value={q} onChange={(e) => setQ(e.target.value)} />
      <ScanButton className="mt-2 w-full" variant="primary" onFound={onScan}>Scan barcode</ScanButton>
      <Button className="mt-2 w-full" onClick={() => onPick({ at: 'describe' })}>Type or say a meal</Button>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button onClick={create}>New food</Button>
        <Button onClick={() => onPick({ at: 'quick' })}>Quick add</Button>
      </div>

      {!searching && usual && usual.length > 0 && (
        <Section title="Your usuals">
          {usual.map((e) => (
            <li key={e.id} className="flex items-center border-b border-line">
              <button type="button" className="min-h-14 min-w-0 flex-1 py-2 text-left" onClick={async () => {
                const food = await resolveFood(e.food_ref)
                if (food) onPick({ at: 'amount', food, quantity: e.quantity, label: e.serving_label })
                else onAgain(e)
              }}>
                <span className="block truncate">{e.name}</span>
                <span className="block truncate text-sm text-dim">{fmtAmount(e.quantity, e.serving_label)} · {line(e.kcal, e.protein_g)}</span>
              </button>
              <button type="button" aria-label={`Add ${e.name}, ${fmtAmount(e.quantity, e.serving_label)}`} onClick={() => onAgain(e)}
                className="ml-3 h-11 w-11 shrink-0 rounded-full bg-control text-2xl leading-none active:bg-line">+</button>
            </li>
          ))}
        </Section>
      )}

      {!searching && own && own.length > 0 && (
        <Section title="My foods">{[...own].reverse().slice(0, 8).map(row)}</Section>
      )}
      {(searching ? results.length > 0 : true) && (
        <Section title={searching ? 'Best matches' : 'Common foods'}>
          {(searching ? results.slice(0, 40) : COMMON_FOODS.slice(0, 30)).map(row)}
        </Section>
      )}
      {more.length > 0 && <Section title="More from the USDA list">{more.map(row)}</Section>}
      {searching && !barcode && results.length === 0 && more.length === 0 && (
        <p className="mt-4 text-soft">No match for “{q.trim()}”. For a packaged food, scan the barcode, or copy the label with New food.</p>
      )}
      {barcode && results.length === 0 && <Online key={q.trim()} code={q.trim()} auto={scanned === q.trim()} line={line} onCreate={create} onPick={(food) => onPick({ at: 'amount', food })} />}
    </>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="text-sm font-medium text-dim">{title}</h3>
      <ul>{children}</ul>
    </section>
  )
}

function FoodRow({ food, note, onClick }: { food: FoodItem; note: string; onClick: () => void }) {
  return (
    <li className="border-b border-line">
      <button type="button" className="min-h-14 w-full py-2 text-left" onClick={onClick}>
        <span className="block truncate">{food.name}{food.brand && <span className="text-dim"> · {food.brand}</span>}</span>
        <span className="block truncate text-sm text-dim">{note}</span>
      </button>
    </li>
  )
}

const LOOKUP_ERRORS = {
  offline: 'You’re offline. Everything else on this screen still works.',
  busy: 'Too many lookups in a row. Wait a minute, then try again.',
  failed: 'Open Food Facts didn’t answer. Try again later, or make the food by hand.',
}

function Online({ code, auto, line, onCreate, onPick }: { code: string; auto: boolean; onCreate: () => void; line: (kcal: number, protein: number) => string; onPick: (f: FoodItem) => void }) {
  const allowed = useLiveQuery(async () => (await getSettings()).onlineFoodSearch, [])
  const [state, setState] = useState<LookupResult | 'idle' | 'loading'>('idle')
  const run = async () => { setState('loading'); setState(await lookupBarcode(code)) }
  const started = useRef(false)
  useEffect(() => {
    if (!auto || !allowed || started.current) return
    started.current = true
    void lookupBarcode(code).then(setState)
  }, [auto, allowed, code])
  if (allowed === undefined) return null

  if (!allowed) {
    return (
      <section className="mt-6 rounded-2xl bg-raised p-4">
        <h3 className="font-medium">Look up this barcode online?</h3>
        <p className="mt-1 text-sm text-soft">
          This sends the barcode and your internet address to Open Food Facts, a free public food database.
          It never includes your food log, profile or workouts. After this, scanning a barcode looks it up right away. You can turn this off in Food targets.
        </p>
        <Button className="mt-3 w-full" onClick={async () => { started.current = true; await setSetting('onlineFoodSearch', true); await run() }}>Allow and look up</Button>
      </section>
    )
  }
  return (
    <section className="mt-6" aria-live="polite">
      {(state === 'idle' || state === 'loading') && (
        <Button className="w-full" disabled={auto || state === 'loading'} onClick={run}>{auto || state === 'loading' ? 'Looking it up…' : 'Look up this barcode online'}</Button>
      )}
      {typeof state === 'object' && !state.ok && (
        <><p className="text-soft">{LOOKUP_ERRORS[state.reason]}</p><Button className="mt-2 w-full" onClick={run}>Try again</Button><Button className="mt-2 w-full" onClick={onCreate}>Add it by hand</Button></>
      )}
      {typeof state === 'object' && state.ok && (state.food
        ? <><ul><FoodRow food={state.food} note={`100 g · ${line(state.food.kcal, state.food.protein_g)}`} onClick={() => state.food && onPick(state.food)} /></ul><OffCredit /></>
        : <>
            <p className="text-soft">Open Food Facts doesn’t have full nutrition facts for this one. Add it from the label once, and it’ll be there next time you scan.</p>
            <Button variant="primary" className="mt-3 w-full" onClick={onCreate}>Add this food</Button>
          </>)}
    </section>
  )
}

function Quick({ meal, onAdd }: { meal: Meal; onAdd: (name: string, m: Macros) => Promise<void> }) {
  const [name, setName] = useState('')
  const [macros, setMacros] = useState(() => macroText())
  const m = readMacros(macros)
  return (
    <div className="space-y-3">
      <h2 className="text-2xl font-bold">Quick add</h2>
      <p className="text-sm text-dim">For a meal out or a rough guess. Only calories are needed.</p>
      <MacroInputs value={macros} onChange={setMacros} />
      <label className="block"><Label>Name (optional)</Label><TextInput placeholder="Dinner out" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <Button variant="primary" className="min-h-14 w-full" disabled={!m} onClick={() => m && onAdd(name.trim() || 'Quick add', m)}>Add to {mealLabel(meal).toLowerCase()}</Button>
    </div>
  )
}
