import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { FoodIdeaLink } from '../components/FoodCheckCard'
import { FoodPicker } from '../components/FoodPicker'
import { ActionButton, Eyebrow, Hero } from '../components/kit'
import { Page } from '../components/Page'
import { Button, Label, TextInput } from '../components/ui'
import { useOnce } from '../components/useOnce'
import { useSettings } from '../db/settings'
import { useToday } from '../components/useToday'
import {
  autoTargetIsStale, deleteEntries, deleteEntry, entriesForDay, getNutritionDay, getNutritionRange, lastMeal, repeatEntries, summarizeNutrition, updateEntry, type NutritionDay,
} from '../db/nutrition'
import { getActiveProfile } from '../db/profile'
import type { FoodEntry, Meal } from '../db/types'
import { addDays, dayLabel, dayToDate, mealFrom } from '../logic/day'
import { fmtAmount, mealForHour, MEALS, mealLabel, parseAmount, scaleMacros, sumMacros } from '../logic/macros'
import { plural } from '../format'
import { selectOnTap } from '../components/selectOnTap'

const ICONS: Record<Meal, string> = {
  breakfast: 'M3 18h18M6 14.5a6 6 0 0 1 12 0M12 4v2.5M4.5 7.5 6 9M19.5 7.5 18 9M7 21h10',
  lunch: 'M3 12h18a9 9 0 0 1-5 7.5H8A9 9 0 0 1 3 12zM9 8.5c-1-1.5 1-2.5 0-4M13 8.5c-1-1.5 1-2.5 0-4',
  dinner: 'M3 17h18M5 17a7 7 0 0 1 14 0M12 10V8M10.5 7.5h3M6 20h12',
  snack: 'M12 8c-1.5-1.5-6.5-1.5-6.5 4 0 4.5 3 8.5 5 8.5.7 0 1-.4 1.5-.4s.8.4 1.5.4c2 0 5-4 5-8.5 0-5.5-5-5.5-6.5-4zM12 8c0-2 1-3.5 3-4',
}

export function Food() {
  const today = useToday()
  const { showCoach } = useSettings()
  const [picked, setPicked] = useState<string | null>(null)
  const day = picked ?? today
  const [adding, setAdding] = useState<Meal | null>(null)
  const [editing, setEditing] = useState<FoodEntry | null>(null)
  const [repeated, setRepeated] = useState<{ day: string; meal: Meal; ids: number[] } | null>(null)
  const once = useOnce()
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
  if (!data) return <Page title="Food"><p className="text-dim">Loading…</p></Page>
  const { profile, info, entries, week, stale, repeats } = data
  const go = (n: number) => { const d = addDays(day, n); setPicked(d === today ? null : d) }
  const arrow = 'h-11 w-11 rounded-xl bg-raised text-xl active:bg-control disabled:opacity-30'

  return (
    <Page title="Food" action={
      <nav aria-label="Food pages" className="flex gap-5">
        <a href="#/food/mine" className="flex min-h-11 items-center">My foods</a>
        <a href="#/food/targets" className="flex min-h-11 items-center">Targets</a>
      </nav>}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <button type="button" aria-label="Day before" className={arrow} onClick={() => go(-1)}>‹</button>
        <p className="text-center font-title text-lg italic">{dayToDate(day).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        <button type="button" aria-label="Day after" className={arrow} disabled={day >= today} onClick={() => go(1)}>›</button>
      </div>

      <Summary info={info} label={dayLabel(day, today)} onToday={day === today ? undefined : () => setPicked(null)}
        onAdd={() => setAdding(mealForHour(new Date().getHours()))} />
      {showCoach && day === today && <FoodIdeaLink />}
      {stale && <a href="#/food/targets" className="mt-2 flex min-h-11 items-center text-sm">Your details changed. Review your target ›</a>}

      <h2 className="mt-7 border-b border-line pb-2 text-xl font-semibold">Meals</h2>
      {MEALS.map((m, i) => {
        const list = entries.filter((e) => e.meal === m.id)
        const before = repeats[i]
        const undo = repeated?.day === day && repeated.meal === m.id && list.some((e) => repeated.ids.includes(e.id)) ? repeated.ids : null
        return (
          <section key={m.id} aria-label={m.label} className="border-b border-line py-3">
            <div className="flex min-h-12 items-center gap-3">
              <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-raised">
                <svg viewBox="0 0 24 24" className="h-5.5 w-5.5" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[m.id]} /></svg>
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold">{m.label}</h3>
                {list.length === 0 && <p className="text-sm text-dim">Nothing logged</p>}
              </div>
              {list.length > 0 && <p className="font-semibold tabular-nums">{Math.round(sumMacros(list).kcal).toLocaleString()} <span className="text-sm font-normal text-dim">cal</span></p>}
              <button type="button" aria-label={`Add to ${m.label.toLowerCase()}`} onClick={() => setAdding(m.id)}
                className="h-11 w-11 shrink-0 rounded-full border border-line bg-raised text-2xl leading-none active:bg-control">+</button>
            </div>
            {list.length > 0 && (
              <ul className="mt-1 pl-14">
                {list.map((e) => (
                  <li key={e.id}>
                    <button type="button" className="flex min-h-13 w-full items-center justify-between gap-3 rounded-lg py-1.5 text-left active:bg-raised" onClick={() => setEditing(e)}>
                      <span className="min-w-0"><span className="block truncate">{e.name}</span>
                        <span className="block truncate text-sm text-dim">{fmtAmount(e.quantity, e.serving_label)} · {Math.round(e.protein_g)} g protein</span></span>
                      <span className="shrink-0 tabular-nums">{Math.round(e.kcal)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {undo && (
              <p role="status" className="mt-1 flex items-center justify-between gap-3 pl-14 text-sm text-dim">
                Added {plural(undo.length, 'food')}
                <button type="button" className="min-h-11 px-3 text-base font-semibold text-soft" onClick={async () => { await deleteEntries(undo); setRepeated(null) }}>Undo</button>
              </p>
            )}
            {list.length === 0 && before && (
              <button type="button" onClick={() => once(`${day} ${m.id}`, async () => {
                const ids = await repeatEntries(before.entries, day, m.id)
                if (ids.length > 0) setRepeated({ day, meal: m.id, ids })
              })}
                className="mt-2 mb-1 flex min-h-[70px] w-full items-center gap-3.5 rounded-2xl border border-line bg-raised p-4 text-left active:bg-control">
                <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 5v5h5M4.6 14a8 8 0 1 0 1.3-7.5L4 10" /></svg>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">Repeat {mealFrom(m.label.toLowerCase(), before.day, today)}</span>
                  <span className="block truncate text-sm text-dim">{before.entries.map((e) => e.name).join(', ')}</span>
                </span>
                <span className="shrink-0 text-sm tabular-nums text-dim">{Math.round(sumMacros(before.entries).kcal).toLocaleString()} cal</span>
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

function Summary({ info, label, onToday, onAdd }: { info: NutritionDay; label: string; onToday?: () => void; onAdd: () => void }) {
  const { totals, target } = info
  const goal = target?.kcal ?? null
  const eaten = Math.round(totals.kcal)
  const left = goal === null ? null : goal - eaten
  return (
    <Hero>
      <section aria-label="Day total">
        <div className="flex min-h-6 items-center justify-between gap-3">
          <Eyebrow>{label}</Eyebrow>
          {onToday && <button type="button" onClick={onToday} className="-my-3 min-h-11 text-sm font-medium">Back to today</button>}
        </div>
        <p className="mt-1 tabular-nums">
          <span className="text-4xl font-bold tracking-tight">{eaten.toLocaleString()}</span>
          <span className="ml-2 text-lg text-dim">{goal !== null ? `/ ${goal.toLocaleString()} cal` : 'calories'}</span>
        </p>
        {left !== null && goal !== null && <>
          <p className="mt-1 text-dim">{left === 0 ? 'Right on your target' : `${Math.abs(left).toLocaleString()} calories ${left > 0 ? 'left' : 'over'}`}</p>
          <Bar value={totals.kcal} max={goal} className="mt-3 h-2" label="Calories" />
        </>}
        <div className="mt-4 grid grid-cols-3 gap-3">
          <Macro name="Protein" value={totals.protein_g} target={target?.protein_g ?? null} />
          <Macro name="Carbs" value={totals.carbs_g} target={target?.carbs_g ?? null} />
          <Macro name="Fat" value={totals.fat_g} target={target?.fat_g ?? null} />
        </div>
        {!target && <a href="#/food/targets" className="mt-2 flex min-h-11 items-center">Set your daily targets ›</a>}
        <ActionButton className={target ? 'mt-5' : 'mt-2'} onClick={onAdd}><span aria-hidden className="mr-2 text-2xl font-normal leading-none">+</span>Add food</ActionButton>
      </section>
    </Hero>
  )
}

function Macro({ name, value, target }: { name: string; value: number; target: number | null }) {
  return (
    <div>
      <p className="text-sm text-dim">{name}</p>
      <p className="whitespace-nowrap tabular-nums"><span className="text-lg font-semibold">{Math.round(value)}</span><span className="text-xs text-dim">{target !== null ? ` / ${target} g` : ' g'}</span></p>
      {target !== null && <Bar value={value} max={target} className="mt-1.5 h-1.5" label={name} />}
    </div>
  )
}

function Bar({ value, max, className, label }: { value: number; max: number; className: string; label: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(max, Math.round(value))} className={`overflow-hidden rounded-full bg-line ${className}`}>
      <div className="h-full rounded-full bg-soft" style={{ width: `${pct}%` }} />
    </div>
  )
}

function Week({ days, selected, today, onPick }: { days: NutritionDay[]; selected: string; today: string; onPick: (day: string) => void }) {
  const s = summarizeNutrition(days.filter((d) => d.day !== today))
  if (days.every((d) => d.entry_count === 0)) return null
  const top = 1.08 * Math.max(1, ...days.map((d) => Math.max(d.totals.kcal, d.target?.kcal ?? 0)))
  return (
    <section aria-label="Last 7 days" className="mt-6 rounded-2xl bg-raised p-4">
      <h2 className="font-semibold">Last 7 days</h2>
      <p className="text-sm text-dim">
        {s.average ? `Averaging ${s.average.kcal.toLocaleString()} cal and ${s.average.protein_g} g protein over ${plural(s.full_days, 'full day')}` : 'Averages show up after your first full day.'}
      </p>
      <ol className="mt-3 grid grid-cols-7 gap-1.5">
        {days.map((d) => (
          <li key={d.day}>
            <button type="button" className="w-full text-center" onClick={() => onPick(d.day)}
              aria-label={`${dayLabel(d.day, today)}: ${d.entry_count ? `${Math.round(d.totals.kcal)} calories` : 'nothing logged'}`}>
              <span className="relative flex h-20 items-end overflow-hidden rounded-lg bg-control/60">
                <span className={`w-full rounded-lg ${d.day === selected ? 'bg-soft' : d.looks_partial ? 'bg-line' : 'bg-dim/50'}`} style={{ height: `${(d.totals.kcal / top) * 100}%` }} />
                {d.target?.kcal ? <span aria-hidden className="absolute inset-x-0 border-t border-dashed border-dim" style={{ bottom: `calc(${(d.target.kcal / top) * 100}% - 1px)` }} /> : null}
              </span>
              <span className={`mt-1 block text-xs ${d.day === selected ? 'text-soft' : 'text-dim'}`}>{dayToDate(d.day).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
            </button>
          </li>
        ))}
      </ol>
      {days.some((d) => d.target?.kcal) && <p className="mt-2 text-xs text-dim">Dashed line is your target.</p>}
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
    <div role="dialog" aria-modal="true" aria-label={`Edit ${entry.name}`} className="fixed inset-0 z-20 flex items-end bg-ink/80" onClick={onClose}>
      <div className="mx-auto w-full max-w-xl rounded-t-3xl bg-raised p-5 pb-8" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-xl font-bold">{entry.name}</h2>
        <p className="text-sm tabular-nums text-dim">{Math.round(m.kcal)} cal · {Math.round(m.protein_g)} g protein · {Math.round(m.carbs_g)} g carbs · {Math.round(m.fat_g)} g fat</p>
        <label className="mt-4 block"><Label>{entry.serving_label === 'g' ? 'Grams' : `How many (${entry.serving_label})`}</Label>
          <TextInput inputMode="decimal" className="!bg-control" value={text} onChange={(e) => setText(e.target.value)} {...selectOnTap} /></label>
        <div role="group" aria-label="Meal" className="mt-3 grid grid-cols-4 gap-1.5">
          {MEALS.map((x) => (
            <button key={x.id} type="button" aria-pressed={x.id === meal} onClick={() => setMeal(x.id)}
              className={`min-h-11 rounded-lg text-sm ${x.id === meal ? 'bg-soft font-medium text-ink' : 'bg-control'}`}>{mealLabel(x.id)}</button>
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
