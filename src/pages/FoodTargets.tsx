import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { FoodCheckCard } from '../components/FoodCheckCard'
import { Page } from '../components/Page'
import { BackLink, Button, Label, TextInput } from '../components/ui'
import { useToday } from '../components/useToday'
import { getNutritionDay, saveAutoTarget, saveTarget, targetInput } from '../db/nutrition'
import { getChanges } from '../db/coach'
import { getActiveProfile } from '../db/profile'
import { setSetting, useSettings } from '../db/settings'
import type { NutritionTarget, Unit } from '../db/types'
import { parseAmount } from '../logic/macros'
import { ACTIVITY, fmtHeight, GOALS, labelOf, SEXES } from '../logic/profile'
import { calorieFloor, checkManual, computeTarget, mayHaveCalorieTarget, type TargetInput, type TargetNote, type TargetResult } from '../logic/targets'

const LB_PER_KG = 2.2046226218

type Mode = NutritionTarget['mode']

export function FoodTargets() {
  const today = useToday()
  const data = useLiveQuery(async () => {
    const profile = await getActiveProfile()
    if (!profile) return null
    // Read before the target: the editor below starts over with the new numbers when SHEA's suggestion is taken or undone.
    const swaps = (await getChanges(profile.id)).filter((c) => c.change.kind === 'food').map((c) => `${c.id}${c.status}`).join()
    return { profile, swaps, input: await targetInput(profile.id), current: (await getNutritionDay(profile.id, today)).target }
  }, [today])
  const settings = useSettings()
  const { showCoach } = settings
  return (
    <Page title="Food targets" back={<BackLink href="#/food">Food</BackLink>}>
      {showCoach && data?.current?.kcal != null && <FoodCheckCard />}
      {data && <Editor key={`${data.profile.id}-${data.swaps}`} profileId={data.profile.id} unit={data.profile.unit} input={data.input} current={data.current} today={today} />}
      <Card title="Online barcode lookup">
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" className="h-6 w-6 shrink-0 accent-accent" checked={settings.onlineFoodSearch} onChange={(e) => setSetting('onlineFoodSearch', e.target.checked)} />
          Allow lookups on Open Food Facts
        </label>
        <p className="text-sm text-dim">When you scan or type a barcode to look it up, the number goes to Open Food Facts with your internet address. It never includes the picture, your food log or your profile.</p>
      </Card>
      <p className="mt-4 text-sm text-dim">
        Targets are estimates for healthy adults, not medical advice. If you’re pregnant or breastfeeding, have a health condition, or have struggled with eating,
        talk to a doctor or dietitian first, and pick No target if numbers don’t help you.
      </p>
      <p className="mt-2 text-xs text-dim">Built-in food values come from the U.S. Department of Agriculture, FoodData Central.</p>
    </Page>
  )
}

function Editor({ profileId, unit, input, current, today }: { profileId: number; unit: Unit; input: TargetInput; current: NutritionTarget | null; today: string }) {
  const { showCoach } = useSettings()
  const [mode, setMode] = useState<Mode>(current?.mode ?? 'auto')
  const [saved, setSaved] = useState(false)
  const auto = computeTarget(input)
  const save = async (t: Omit<NutritionTarget, 'id' | 'profile_id' | 'from_day'>) => { await saveTarget(profileId, today, t); setSaved(true) }
  return (
    <>
      <div role="group" aria-label="Kind of target" className="grid grid-cols-3 gap-1.5">
        {([['auto', 'Suggested'], ['manual', 'My own'], ['off', 'No target']] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={mode === id} onClick={() => { setMode(id); setSaved(false) }}
            className={`min-h-12 rounded-xl text-sm ${mode === id ? 'bg-soft font-medium text-ink' : 'bg-control'}`}>{label}</button>
        ))}
      </div>
      {mode === 'auto' && (
        <>
          <Result r={auto} input={input} />
          <Button variant="primary" className="mt-3 min-h-14 w-full" disabled={auto.missing.length > 0 || auto.protein_g === null}
            onClick={async () => setSaved(await saveAutoTarget(profileId, today))}>Use this from today</Button>
          <About unit={unit} input={input} />
        </>
      )}
      {mode === 'manual' && <Manual input={input} start={current ?? auto} onSave={save} />}
      {mode === 'off' && (
        <Card title="Just log">
          <p className="text-soft">See what you ate without a number to hit.{showCoach && ' The coach won’t comment on calories.'}</p>
          <Button variant="primary" className="w-full" onClick={() => save({ mode: 'off', kcal: null, protein_g: null, carbs_g: null, fat_g: null })}>Turn targets off</Button>
        </Card>
      )}
      {saved && <p role="status" className="mt-3 text-center text-soft">Saved. It applies from today; past days keep their old target.</p>}
    </>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <section className="mt-3 space-y-3 rounded-2xl bg-raised p-4"><h2 className="font-semibold">{title}</h2>{children}</section>
}

const NOTES: Record<TargetNote, string> = {
  'under-18': 'You’re under 18, so there’s no calorie target. Your body is still growing and needs plenty of food. Eat regular meals, and use the protein number as a guide.',
  'no-deficit-low-weight': 'You’re already light for your height, so this holds your weight instead of cutting.',
  floor: 'Raised to the lowest amount SHEA will suggest for you.',
  'assumed-activity': 'Assumes a lightly active day outside training. Set yours in your profile.',
  'assumed-sex': 'Uses the midpoint of the formulas for men and women.',
  'assumed-goal': 'No goal picked, so this holds your weight.',
}
const MISSING = { age: 'age', height: 'height', weight: 'bodyweight' }

function Result({ r, input }: { r: TargetResult; input: TargetInput }) {
  if (r.missing.length > 0) return <Card title="A few things first"><p className="text-soft">Fill in your {r.missing.map((m) => MISSING[m]).join(', ').replace(/, ([^,]*)$/, ' and $1')} in <a href="#/profile" className="underline underline-offset-2">your profile</a> to get a target.</p></Card>
  const diff = r.kcal !== null && r.maintenance !== null ? r.kcal - r.maintenance : 0
  return (
    <section className="mt-3 rounded-3xl border border-line bg-linear-135 from-hero to-raised p-5">
      {r.kcal !== null && (
        <>
          <p className="text-5xl font-bold tabular-nums tracking-tight">{r.kcal.toLocaleString()}</p>
          <p className="mt-1 text-soft">calories a day</p>
          <p className="mt-2 text-sm text-dim">
            About {r.maintenance!.toLocaleString()} would hold your weight.{' '}
            {diff <= -50 ? `This is ${-diff} below that, a steady pace that protects muscle.` : diff >= 50 ? (input.goal === 'muscle' ? `This adds ${diff} to build muscle without much fat.` : `This is ${diff} above that.`) : 'This matches it.'}
          </p>
        </>
      )}
      <dl className="mt-4 flex gap-6">
        {([['Protein', r.protein_g], ['Carbs', r.carbs_g], ['Fat', r.fat_g]] as const).filter(([, v]) => v !== null).map(([k, v]) => (
          <div key={k}><dt className="text-sm text-dim">{k}</dt><dd className="text-xl font-semibold tabular-nums">{v} g</dd></div>
        ))}
      </dl>
      {r.notes.length > 0 && <ul className="mt-4 space-y-1 text-sm text-soft">{r.notes.map((n) => <li key={n}>{NOTES[n]}</li>)}</ul>}
    </section>
  )
}

function Manual({ input, start, onSave }: { input: TargetInput; start: Pick<TargetResult, 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g'>; onSave: (t: Omit<NutritionTarget, 'id' | 'profile_id' | 'from_day'>) => void }) {
  const adult = mayHaveCalorieTarget(input.age)
  const str = (n: number | null) => (n === null ? '' : String(n))
  const [f, setF] = useState({ kcal: str(start.kcal), protein_g: str(start.protein_g), carbs_g: str(start.carbs_g), fat_g: str(start.fat_g) })
  const get = (s: string) => (s.trim() === '' ? null : parseAmount(s))
  const bad = Object.values(f).some((s) => s.trim() !== '' && parseAmount(s) === null)
  const t = { kcal: adult ? get(f.kcal) : null, protein_g: get(f.protein_g), carbs_g: adult ? get(f.carbs_g) : null, fat_g: adult ? get(f.fat_g) : null }
  const problem = checkManual(t, input.age, input.sex)
  const empty = Object.values(t).every((v) => v === null)
  const fields = ([['kcal', 'Calories'], ['protein_g', 'Protein (g)'], ['carbs_g', 'Carbs (g)'], ['fat_g', 'Fat (g)']] as const).filter(([k]) => adult || k === 'protein_g')
  return (
    <Card title="Your own numbers">
      {!adult && <p className="text-sm text-soft">{input.age === null ? 'Add your age in your profile to set calories.' : NOTES['under-18']}</p>}
      <div className="grid grid-cols-2 gap-3">
        {fields.map(([k, label]) => (
          <label key={k}><Label>{label}</Label><TextInput inputMode="decimal" className="!bg-control" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
        ))}
      </div>
      <p className="text-sm text-dim">Leave a box empty to skip that number.</p>
      {bad && <p role="alert" className="text-sm text-mark">Use plain numbers, like 150.</p>}
      {problem === 'below-floor' && <p role="alert" className="text-sm text-mark">SHEA doesn’t go below {calorieFloor(input.sex).toLocaleString()} calories. Eating less than that should be planned with a doctor or dietitian.</p>}
      {problem === 'too-high' && <p role="alert" className="text-sm text-mark">That’s over 7,000 calories. Check the number.</p>}
      {problem === 'macros-exceed' && <p role="alert" className="text-sm text-mark">Those macros add up to more than the calories. You can still save.</p>}
      <Button variant="primary" className="w-full" disabled={bad || empty || (problem !== null && problem !== 'macros-exceed')} onClick={() => onSave({ mode: 'manual', ...t })}>Use these from today</Button>
    </Card>
  )
}

/** The answers behind the estimate. They're changed in one place: the profile. */
function About({ unit, input }: { unit: Unit; input: TargetInput }) {
  const weight = input.weight_kg === null ? null : `${Math.round(input.weight_kg * (unit === 'kg' ? 1 : LB_PER_KG) * 10) / 10} ${unit}`
  const rows: [string, string | null][] = [
    ['Age', input.age === null ? null : String(input.age)],
    ['Height', input.height_cm === null ? null : fmtHeight(input.height_cm, unit)],
    ['Bodyweight', weight],
    ['Sex', labelOf(SEXES, input.sex)],
    ['Goal', labelOf(GOALS, input.goal)],
    ['Outside the gym', labelOf(ACTIVITY, input.activity)],
    ['Training days a week', input.training_days === null ? null : String(input.training_days)],
  ]
  return (
    <Card title="Based on">
      <dl>
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 border-t border-line py-2.5 first:border-0"><dt className="text-dim">{k}</dt><dd className="text-right">{v ?? 'Not set'}</dd></div>
        ))}
      </dl>
      <a href="#/profile" className="flex min-h-11 items-center text-soft">Change in your profile ›</a>
    </Card>
  )
}
