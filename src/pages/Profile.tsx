import { useSettings } from '../db/settings'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { logBodyWeight } from '../db/bodyweight'
import { db } from '../db/db'
import { getActiveProfile, otherProfiles, setActiveProfile } from '../db/profile'
import { DEFAULT_NAME } from '../db/profileDefaults'
import { deleteProfile, updateProfile } from '../db/repo'
import type { Profile as ProfileRecord } from '../db/types'
import { Page } from '../components/Page'
import { CoachAvatar } from '../components/CoachAvatar'
import { HeightInput, MultiChips, NumberChips, UnitToggle } from '../components/ProfileFields'
import { BackLink, Button, Label, TextInput } from '../components/ui'
import { plural } from '../format'
import { goalChange } from '../logic/interview'
import {
  ACTIVITY, ALLERGENS, currentAge, DIETS, EQUIPMENT_ACCESS, EXPERIENCE, GOALS, goalTooLow, INJURY_AREAS, MAX_AGE, MIN_AGE,
  parseAge, parseWeight, PRIVACY_LINE, SEXES, TRAINING_DAYS, validEmail, validPhone, type Option,
} from '../logic/profile'

export function Profile() {
  const data = useLiveQuery(async () => {
    const profile = await getActiveProfile()
    if (!profile) return null
    const latest = (await db.body_weights.where('profile_id').equals(profile.id).sortBy('date')).at(-1) ?? null
    return { profile, latest, age: currentAge(profile, Date.now()), others: await otherProfiles() }
  }, [])
  const { showCoach } = useSettings()
  if (!data) return null
  const { profile: p, latest, age, others } = data
  const set = (changes: Partial<Omit<ProfileRecord, 'id'>>) => updateProfile(p.id, changes)
  const goalUnit = p.goal_weight_unit ?? p.unit

  return (
    <Page title="Your profile" back={<BackLink href="#/more">More</BackLink>}>
      <p className="mb-4 text-sm text-dim">What SHEA knows about you. Changes save as you go. {PRIVACY_LINE}</p>

      {showCoach && <a href="#/interview" onClick={() => { if (p.interview_done_at !== null) void set({ interview_step: null }) }}
        className="mb-4 flex min-h-16 items-center gap-3 rounded-xl bg-raised p-4 active:bg-control">
        <CoachAvatar size={40} />
        <span className="flex-1">
          <span className="block font-medium">{p.interview_done_at === null ? 'Finish your interview' : 'Redo the interview'}</span>
          <span className="block text-sm text-dim">{p.interview_done_at === null ? 'Pick up where you left off' : 'Go through the questions again with SHEA'}</span>
        </span>
        <span className="text-dim" aria-hidden>›</span>
      </a>}

      <Section title="About you">
        <TextField label="Name" value={p.name === DEFAULT_NAME ? '' : p.name} autoComplete="given-name" error="Enter a name."
          onSave={(t) => t !== '' && set({ name: t })} />
        <TextField label="Age" value={age === null ? '' : String(age)} inputMode="numeric" error={`Enter an age from ${MIN_AGE} to ${MAX_AGE}.`}
          onSave={(t) => {
            if (!t) return set({ age: null, age_at: null })
            const n = parseAge(t)
            return n !== null && set({ age: n, age_at: Date.now() })
          }} />
        <TextField label="Email" value={p.email ?? ''} type="email" autoComplete="email" error="That email doesn’t look right."
          onSave={(t) => (!t || validEmail(t)) && set({ email: t || null })} />
        <TextField label="Phone number" value={p.phone ?? ''} type="tel" autoComplete="tel" error="That number doesn’t look right."
          onSave={(t) => (!t || validPhone(t)) && set({ phone: t || null })} />
      </Section>

      <Section title="Body">
        <div>
          <Label>Units</Label>
          <UnitToggle unit={p.unit} labels={{ lb: 'Feet and pounds', kg: 'Centimeters and kilos' }} onChange={(unit) => set({ unit })} />
          <p className="mt-1 text-xs text-dim">New sets use this unit. Past sets keep the unit you logged them in.</p>
        </div>
        <div><Label>Height</Label>
          <HeightInput key={p.unit} unit={p.unit} cm={p.height_cm} onChange={(v) => { if (v !== 'invalid') void set({ height_cm: v }) }} /></div>
        <TextField key={`w-${p.unit}`} label={`Weight today, ${p.unit}`} value={latest?.unit === p.unit ? String(latest.weight) : ''} inputMode="decimal"
          error={`Enter a weight in ${p.unit}.`}
          onSave={(t) => { const w = parseWeight(t, p.unit); return w !== null && logBodyWeight(p.id, Date.now(), w, p.unit) }} />
        <a href="#/progress/body" className="flex min-h-11 items-center text-sm">See your weight history ›</a>
        <Select label="Sex, for calorie formulas only" options={SEXES} value={p.sex} empty="Prefer not to say" onChange={(sex) => set({ sex })} />
      </Section>

      <Section title="Training">
        <Select label="Goal" options={GOALS} value={p.goal} onChange={(g) => set(g === null ? { goal: null, goal_weight: null, goal_weight_unit: null } : goalChange(g, p))} />
        {(p.goal === 'muscle' || p.goal === 'fat_loss') && (age ?? 0) >= 18 && (
          <TextField key={`g-${goalUnit}`} label={`Goal weight, ${goalUnit}`} value={p.goal_weight === null ? '' : String(p.goal_weight)} inputMode="decimal"
            error="Enter a weight in the healthy range for your height."
            onSave={(t) => {
              if (!t) return set({ goal_weight: null, goal_weight_unit: null })
              const w = parseWeight(t, goalUnit)
              return w !== null && !goalTooLow(w, goalUnit, p.height_cm) && set({ goal_weight: w, goal_weight_unit: goalUnit })
            }} />
        )}
        <Select label="Lifting experience" options={EXPERIENCE} value={p.experience} onChange={(experience) => set({ experience })} />
        <div><Label>Training days a week</Label>
          <NumberChips label="Training days a week" options={TRAINING_DAYS} value={p.training_days} onPick={(training_days) => set({ training_days })} /></div>
        <Select label="Equipment" options={EQUIPMENT_ACCESS} value={p.equipment} onChange={(equipment) => set({ equipment })} />
        <Select label="A normal day outside the gym" options={ACTIVITY} value={p.activity} onChange={(activity) => set({ activity })} />
      </Section>

      <Section title="Injuries to work around">
        <MultiChips label="Injuries" options={INJURY_AREAS} value={p.injuries ?? []} onChange={(injuries) => set({ injuries })} />
        <TextField label="Notes" value={p.injury_notes} onSave={(t) => set({ injury_notes: t })} />
      </Section>

      <Section title="Food">
        <Select label="How you eat" options={DIETS} value={p.diet} onChange={(diet) => set({ diet })} />
        <div><Label>Allergies</Label>
          <MultiChips label="Allergies" options={ALLERGENS} value={p.allergies ?? []} onChange={(allergies) => set({ allergies })} /></div>
        <TextField label="Other foods to avoid" value={p.food_notes} onSave={(t) => set({ food_notes: t })} />
      </Section>

      {others.length > 0 && (
        <Section title="Other lifters on this phone">
          <p className="text-sm text-dim">SHEA is now for one person. Nothing from these lifters was deleted, and your JSON backup includes them.</p>
          <ul className="space-y-3">
            {others.map((o) => (
              <li key={o.id} className="rounded-xl bg-control p-3">
                <p className="font-medium">{o.name} <span className="font-normal text-dim">· {plural(o.workouts, 'workout')}</span></p>
                <div className="mt-2 flex gap-2">
                  <Button className="flex-1 !bg-line" onClick={() => setActiveProfile(o.id)}>This one is me</Button>
                  <Button variant="ghost" className="!text-mark" onClick={async () => {
                    if (confirm(`Delete ${o.name} and their ${plural(o.workouts, 'workout')}? This can’t be undone. Back up first if unsure.`)) await deleteProfile(o.id)
                  }}>Delete</Button>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </Page>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-4 space-y-4 rounded-xl bg-raised p-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

/** Saves when you leave the field. `onSave` returns false to reject the text. */
function TextField({ label, value, error = '', onSave, ...input }: {
  label: string; value: string; error?: string; onSave: (text: string) => unknown
  type?: string; inputMode?: 'numeric' | 'decimal'; autoComplete?: string
}) {
  const [bad, setBad] = useState(false)
  return (
    <label className="block">
      <Label>{label}</Label>
      <TextInput key={value} defaultValue={value} maxLength={200} className="!bg-control" aria-invalid={bad} {...input}
        onBlur={(e) => {
          const t = e.target.value.trim()
          setBad(t !== value && onSave(t) === false)
        }} />
      {bad && <span role="alert" className="mt-1 block text-sm text-mark">{error}</span>}
    </label>
  )
}

function Select<T extends string>({ label, options, value, empty = 'Not set', onChange }: {
  label: string; options: readonly Option<T>[]; value: T | null; empty?: string; onChange: (v: T | null) => void
}) {
  return (
    <label className="block">
      <Label>{label}</Label>
      <select value={value ?? ''} onChange={(e) => onChange((e.target.value || null) as T | null)} className="min-h-12 w-full rounded-xl bg-control px-3">
        <option value="">{empty}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  )
}
