import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { FoodPicker } from '../components/FoodPicker'
import { Page } from '../components/Page'
import { Button, Label, TextInput } from '../components/ui'
import { useToday } from '../components/useToday'
import {
  autoTargetIsStale, deleteEntry, entriesForDay, getNutritionDay, getNutritionRange, lastMeal, repeatEntries, summarizeNutrition, updateEntry, type NutritionDay,
} from '../db/nutrition'
import { getActiveProfile } from '../db/profile'
import type { FoodEntry, Meal } from '../db/types'
import { addDays, dayLabel, dayToDate } from '../logic/day'
import { fmtAmount, mealForHour, MEALS, mealLabel, parseAmount, scaleMacros, sumMacros } from '../logic/macros'
import { plural } from '../format'

export function Food() {
  const today = useToday()
  const [picked, setPicked] = useState<string | null>(null)
  const day = picked ?? today
  const [adding, setAdding] = useState<Meal | null>(null)
  const [editing, setEditing] = useState<FoodEntry | null>(null)
  const data = useLiveQuery(async () => {
    const profile = await getActiveProfile()
    if (!profile) return null
    const [info, entries, week, stale, repeats] = await Promise.all([
      getNutritionDay(profile.id, day), entriesForDay(profile.id, day), getNutritionRange(profile.id, addDays(day, -6), day),
      day === today ? autoTargetIsStale(profile.id, today) : false,
      Promise.all(MEALS.map((m) => lastMeal(profile.id, m.id, day))),
    ])
    return { profile, info, entries, week, stale, repeats }
  }, [day, today])
  if (!data) return <Page title="Food"><p className="text-zinc-400">Loading…</p></Page>
  const { profile, info, entries, week, stale, repeats } = data
  const go = (n: number) => { const d = addDays(day, n); setPicked(d === today ? null : d) }

  return (
    <Page title="Food" action={
      <nav aria-label="Food pages" className="flex gap-5">
        <a href="#/food/mine" className="flex min-h-11 items-center text-amber-200">My foods</a>
        <a href="#/food/targets" className="flex min-h-11 items-center text-amber-200">Targets</a>
      </nav>}>
      <div className="mb-3 flex items-center justify-between">
        <button type="button" aria-label="Day before" className="h-11 w-11 rounded-xl bg-zinc-900 text-xl active:bg-zinc-800" onClick={() => go(-1)}>‹</button>
        <button type="button" className="min-h-11 px-4 font-medium" onClick={() => setPicked(null)} aria-label={`${dayLabel(day, today)}. Go to today`}>{dayLabel(day, today)}</button>
        <button type="button" aria-label="Day after" className="h-11 w-11 rounded-xl bg-zinc-900 text-xl active:bg-zinc-800 disabled:opacity-30" disabled={day >= today} onClick={() => go(1)}>›</button>
      </div>

      <Summary info={info} />
      {stale && <a href="#/food/targets" className="mt-2 flex min-h-11 items-center text-sm text-amber-200">Your details changed. Review your target ›</a>}
      <Button variant="primary" className="mt-3 min-h-14 w-full text-lg" onClick={() => setAdding(mealForHour(new Date().getHours()))}>Add food</Button>

      {MEALS.map((m, i) => {
        const list = entries.filter((e) => e.meal === m.id)
        const before = repeats[i]
        return (
          <section key={m.id} aria-label={m.label} className="mt-3 rounded-2xl bg-zinc-900 p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">{m.label}{list.length > 0 && <span className="ml-2 text-sm font-normal tabular-nums text-zinc-400">{Math.round(sumMacros(list).kcal).toLocaleString()} cal</span>}</h2>
              <button type="button" aria-label={`Add to ${m.label.toLowerCase()}`} onClick={() => setAdding(m.id)}
                className="-my-2 -mr-1 h-11 w-11 rounded-full bg-zinc-800 text-2xl leading-none active:bg-zinc-700">+</button>
            </div>
            {list.length > 0 && (
              <ul className="mt-2">
                {list.map((e) => (
                  <li key={e.id} className="border-t border-zinc-800">
                    <button type="button" className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => setEditing(e)}>
                      <span className="min-w-0"><span className="block truncate">{e.name}</span>
                        <span className="block truncate text-sm text-zinc-400">{fmtAmount(e.quantity, e.serving_label)} · {Math.round(e.protein_g)} g protein</span></span>
                      <span className="tabular-nums">{Math.round(e.kcal)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {list.length === 0 && before && (
              <button type="button" onClick={() => repeatEntries(before.entries, day, m.id)}
                className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-xl bg-zinc-800/60 px-3 py-2 text-left active:bg-zinc-800">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">Repeat {repeatLabel(before.day, day)}</span>
                  <span className="block truncate text-sm text-zinc-400">{before.entries.map((e) => e.name).join(', ')}</span>
                </span>
                <span className="text-sm tabular-nums text-zinc-300">{Math.round(sumMacros(before.entries).kcal)}</span>
              </button>
            )}
          </section>
        )
      })}

      <Week days={week} selected={day} today={today} onPick={(d) => setPicked(d === today ? null : d)} />

      {adding && <FoodPicker profileId={profile.id} day={day} meal={adding} onClose={() => setAdding(null)} />}
      {editing && <EditEntry entry={editing} onClose={() => setEditing(null)} />}
    </Page>
  )
}

function repeatLabel(from: string, day: string) {
  return from === addDays(day, -1) ? 'the day before' : dayToDate(from).toLocaleDateString(undefined, { weekday: 'long' })
}

function Summary({ info }: { info: NutritionDay }) {
  const { totals, target } = info
  const goal = target?.kcal ?? null
  const left = goal === null ? null : Math.round(goal - totals.kcal)
  return (
    <section aria-label="Day total" className="relative overflow-hidden rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-800 via-zinc-900 to-zinc-950 p-5">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-amber-500/20 blur-3xl" />
      <div className="relative">
        {left !== null ? (
          <>
            <p className="text-5xl font-bold tabular-nums tracking-tight">{Math.abs(left).toLocaleString()}</p>
            <p className="mt-1 text-zinc-300">{left >= 0 ? 'calories left' : 'calories over'} <span className="text-zinc-400">· {Math.round(totals.kcal).toLocaleString()} of {goal!.toLocaleString()} eaten</span></p>
            <Bar value={totals.kcal} max={goal!} className="mt-4 h-2.5" label="Calories" />
          </>
        ) : (
          <>
            <p className="text-5xl font-bold tabular-nums tracking-tight">{Math.round(totals.kcal).toLocaleString()}</p>
            <p className="mt-1 text-zinc-300">calories logged</p>
          </>
        )}
        <div className="mt-5 grid grid-cols-3 gap-3">
          <Macro name="Protein" value={totals.protein_g} target={target?.protein_g ?? null} />
          <Macro name="Carbs" value={totals.carbs_g} target={target?.carbs_g ?? null} />
          <Macro name="Fat" value={totals.fat_g} target={target?.fat_g ?? null} />
        </div>
        {!target && <a href="#/food/targets" className="mt-4 flex min-h-11 items-center text-amber-200">Set your daily targets ›</a>}
      </div>
    </section>
  )
}

function Macro({ name, value, target }: { name: string; value: number; target: number | null }) {
  return (
    <div>
      <p className="text-sm text-zinc-400">{name}</p>
      <p className="whitespace-nowrap tabular-nums"><span className="text-lg font-semibold">{Math.round(value)}</span><span className="text-xs text-zinc-400">{target !== null ? ` / ${target} g` : ' g'}</span></p>
      {target !== null && <Bar value={value} max={target} className="mt-1.5 h-1.5" label={name} />}
    </div>
  )
}

function Bar({ value, max, className, label }: { value: number; max: number; className: string; label: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(max, Math.round(value))} className={`overflow-hidden rounded-full bg-zinc-700/60 ${className}`}>
      <div className="h-full rounded-full bg-zinc-100" style={{ width: `${pct}%` }} />
    </div>
  )
}

function Week({ days, selected, today, onPick }: { days: NutritionDay[]; selected: string; today: string; onPick: (day: string) => void }) {
  const s = summarizeNutrition(days.filter((d) => d.day !== today))
  if (days.every((d) => d.entry_count === 0)) return null
  const top = 1.08 * Math.max(1, ...days.map((d) => Math.max(d.totals.kcal, d.target?.kcal ?? 0)))
  return (
    <section aria-label="Last 7 days" className="mt-3 rounded-2xl bg-zinc-900 p-4">
      <h2 className="font-semibold">Last 7 days</h2>
      <p className="text-sm text-zinc-400">
        {s.average ? `Averaging ${s.average.kcal.toLocaleString()} cal and ${s.average.protein_g} g protein over ${plural(s.full_days, 'full day')}` : 'Averages show up after your first full day.'}
      </p>
      <ol className="mt-3 grid grid-cols-7 gap-1.5">
        {days.map((d) => (
          <li key={d.day}>
            <button type="button" className="w-full text-center" onClick={() => onPick(d.day)}
              aria-label={`${dayLabel(d.day, today)}: ${d.entry_count ? `${Math.round(d.totals.kcal)} calories` : 'nothing logged'}`}>
              <span className="relative flex h-20 items-end overflow-hidden rounded-lg bg-zinc-800/60">
                <span className={`w-full rounded-lg ${d.day === selected ? 'bg-zinc-100' : d.looks_partial ? 'bg-zinc-700' : 'bg-zinc-500'}`} style={{ height: `${(d.totals.kcal / top) * 100}%` }} />
                {d.target?.kcal ? <span aria-hidden className="absolute inset-x-0 border-t border-dashed border-amber-200/80" style={{ bottom: `calc(${(d.target.kcal / top) * 100}% - 1px)` }} /> : null}
              </span>
              <span className={`mt-1 block text-xs ${d.day === selected ? 'text-zinc-100' : 'text-zinc-400'}`}>{dayToDate(d.day).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
            </button>
          </li>
        ))}
      </ol>
      {days.some((d) => d.target?.kcal) && <p className="mt-2 text-xs text-zinc-400">Dashed line is your target.</p>}
    </section>
  )
}

function EditEntry({ entry, onClose }: { entry: FoodEntry; onClose: () => void }) {
  const [text, setText] = useState(String(entry.quantity))
  const [meal, setMeal] = useState(entry.meal)
  const quantity = parseAmount(text)
  const ok = quantity !== null && quantity > 0
  const m = scaleMacros(entry, (quantity ?? 0) / entry.quantity)
  return (
    <div role="dialog" aria-modal="true" aria-label={`Edit ${entry.name}`} className="fixed inset-0 z-20 flex items-end bg-black/70" onClick={onClose}>
      <div className="mx-auto w-full max-w-xl rounded-t-3xl bg-zinc-900 p-5 pb-8" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-xl font-bold">{entry.name}</h2>
        <p className="text-sm tabular-nums text-zinc-400">{Math.round(m.kcal)} cal · {Math.round(m.protein_g)} g protein · {Math.round(m.carbs_g)} g carbs · {Math.round(m.fat_g)} g fat</p>
        <label className="mt-4 block"><Label>{entry.serving_label === 'g' ? 'Grams' : `How many (${entry.serving_label})`}</Label>
          <TextInput inputMode="decimal" className="!bg-zinc-800" value={text} onChange={(e) => setText(e.target.value)} onFocus={(e) => e.target.select()} /></label>
        <div role="group" aria-label="Meal" className="mt-3 grid grid-cols-4 gap-1.5">
          {MEALS.map((x) => (
            <button key={x.id} type="button" aria-pressed={x.id === meal} onClick={() => setMeal(x.id)}
              className={`min-h-11 rounded-lg text-sm ${x.id === meal ? 'bg-zinc-100 font-medium text-zinc-950' : 'bg-zinc-800'}`}>{mealLabel(x.id)}</button>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={async () => { await deleteEntry(entry.id); onClose() }}>Remove</Button>
          <Button variant="primary" disabled={!ok} onClick={async () => { if (ok) { await updateEntry(entry.id, { quantity, meal, ...m }); onClose() } }}>Save</Button>
        </div>
      </div>
    </div>
  )
}
