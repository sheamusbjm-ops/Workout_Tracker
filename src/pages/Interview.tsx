import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ensureBeginnerProgram } from '../db/beginner'
import { logBodyWeight } from '../db/bodyweight'
import { db } from '../db/db'
import { getActiveProfile } from '../db/profile'
import { DEFAULT_NAME } from '../db/profileDefaults'
import { DEFAULT_SPLIT_NAME } from '../db/seed'
import { setActiveSplit, updateProfile } from '../db/repo'
import type { Profile, Unit } from '../db/types'
import { CharacterEditor } from '../components/CharacterEditor'
import { CoachAvatar } from '../components/CoachAvatar'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { ChoiceList, HeightInput, MultiChips, NumberChips, UnitToggle } from '../components/ProfileFields'
import { Button, TextInput } from '../components/ui'
import { readLook } from '../logic/look'
import {
  currentStep, goalChange, picksProgram, progress, stepAfter, stepBefore, suggestedProgram, transcript,
  type InterviewContext, type StepId,
} from '../logic/interview'
import {
  ACTIVITY, ALLERGENS, currentAge, DIETS, EQUIPMENT_ACCESS, EXPERIENCE, GOALS, goalTooLow, INJURY_AREAS, MAX_AGE, MIN_AGE,
  parseAge, parseWeight, PRIVACY_LINE, SEXES, TRAINING_DAYS, validEmail, validPhone,
} from '../logic/profile'

export function Interview() {
  const ctx = useLiveQuery(async (): Promise<InterviewContext | null> => {
    const profile = await getActiveProfile()
    if (!profile) return null
    const latest = (await db.body_weights.where('profile_id').equals(profile.id).sortBy('date')).at(-1)
    const workouts = await db.workouts.where('profile_id').equals(profile.id).filter((w) => w.ended_at !== null).count()
    return { profile, weight: latest ? { weight: latest.weight, unit: latest.unit } : null, workouts, now: Date.now() }
  }, [])
  const step = ctx ? currentStep(ctx) : null
  const endRef = useRef<HTMLDivElement>(null)
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [step?.id])
  if (!ctx || !step) return null
  const { profile } = ctx
  const back = stepBefore(step.id, ctx)

  /** Save an answer and move on in one write, so closing the app never loses either. */
  async function save(changes: Partial<Omit<Profile, 'id'>> = {}) {
    const next = stepAfter(step!.id, { ...ctx!, profile: { ...profile, ...changes } })
    await updateProfile(profile.id, { ...changes, interview_step: next })
  }
  const goTo = (id: StepId) => updateProfile(profile.id, { interview_step: id })

  async function later() {
    if (profile.interview_done_at === null) await updateProfile(profile.id, { interview_later_at: Date.now() })
    window.location.hash = '#/'
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 pt-safe">
      <header className="sticky top-0 z-10 -mx-4 bg-zinc-950/95 px-4 pb-3 pt-4 backdrop-blur">
        <div className="flex items-center gap-3">
          <CoachAvatar size={40} />
          <div className="flex-1">
            <h1 className="font-serif text-xl font-semibold leading-tight">SHEA</h1>
            <p className="text-xs text-zinc-400">Smart Health &amp; Exercise Assistant</p>
          </div>
          {step.id !== 'done' && (
            <button type="button" onClick={later} className="min-h-11 px-2 text-sm text-amber-200">
              {profile.interview_done_at === null ? 'Finish later' : 'Close'}
            </button>
          )}
        </div>
        <div role="progressbar" aria-label="Interview progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress(ctx) * 100)}
          className="mt-3 h-1 overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full rounded-full bg-zinc-100 transition-[width]" style={{ width: `${progress(ctx) * 100}%` }} />
        </div>
      </header>

      <div className="flex flex-1 flex-col justify-end gap-3 py-4">
        {step.id === 'player' && <PlayerAvatar size={180} view="full" alt="Your character" className="mx-auto" />}
        {transcript(ctx).map((t) => (
          <div key={t.id} className="space-y-3">
            <Bubble>{t.ask}</Bubble>
            <div className="flex justify-end">
              <button type="button" onClick={() => goTo(t.id)} aria-label={`Change your answer: ${t.answer}`}
                className={`max-w-[80%] break-words rounded-2xl rounded-br-md px-4 py-2.5 text-left ${t.answer === 'Skipped' ? 'bg-zinc-900 text-zinc-400' : 'bg-zinc-100 text-zinc-950'}`}>
                {t.answer}
              </button>
            </div>
          </div>
        ))}
        <div aria-live="polite"><Bubble>{step.ask(ctx)}</Bubble></div>
      </div>

      <section aria-label="Your answer" className="-mx-4 rounded-t-3xl bg-zinc-900 px-4 pb-6 pt-4">
        <Answer key={step.id} id={step.id} ctx={ctx} save={save} />
        {step.id !== 'done' && (
          <div className="mt-2 flex justify-between text-sm">
            {back ? <button type="button" className="min-h-11 pr-4 text-zinc-300" onClick={() => goTo(back)}>‹ Back</button> : <span />}
            {!step.required && <button type="button" className="min-h-11 pl-4 text-zinc-300" onClick={() => save()}>Skip</button>}
          </div>
        )}
        {step.id === 'name' && <p className="mt-3 text-sm text-zinc-400">Takes about two minutes. {PRIVACY_LINE}</p>}
        <div className="pb-safe" />
      </section>
      <div ref={endRef} />
    </main>
  )
}

function Bubble({ children }: { children: ReactNode }) {
  return <p className="w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-zinc-800 px-4 py-2.5">{children}</p>
}

type Save = (changes?: Partial<Omit<Profile, 'id'>>) => Promise<void>

function Answer({ id, ctx, save }: { id: StepId; ctx: InterviewContext; save: Save }) {
  const { profile: p } = ctx
  switch (id) {
    case 'player': return (
      <div className="space-y-3">
        <CharacterEditor profile={p} />
        <Button variant="primary" className="w-full" onClick={() => save({ player_look: readLook(p.player_look) })}>{p.player_look === null ? 'Looks good' : 'That’s me'}</Button>
      </div>
    )
    case 'name': return <NameAnswer p={p} save={save} />
    case 'age': return <AgeAnswer ctx={ctx} save={save} />
    case 'body': return <BodyAnswer ctx={ctx} save={save} />
    case 'sex': return (
      <div className="space-y-2">
        <ChoiceList label="Sex for calorie formulas" options={SEXES} value={p.sex} onPick={(sex) => save({ sex })} />
        <Button className="w-full text-left" onClick={() => save({ sex: null })}>Prefer not to say</Button>
      </div>
    )
    case 'goal': return <ChoiceList label="Goal" options={GOALS} value={p.goal} onPick={(g) => save(goalChange(g, p))} />
    case 'goal_weight': return <GoalWeightAnswer p={p} save={save} />
    case 'experience': return <ChoiceList label="Experience" options={EXPERIENCE} value={p.experience} onPick={(experience) => save({ experience })} />
    case 'training_days': return <NumberChips label="Days a week" options={TRAINING_DAYS} value={p.training_days} onPick={(training_days) => save({ training_days })} />
    case 'equipment': return <ChoiceList label="Equipment" options={EQUIPMENT_ACCESS} value={p.equipment} onPick={(equipment) => save({ equipment })} />
    case 'activity': return <ChoiceList label="Daily activity" options={ACTIVITY} value={p.activity} onPick={(activity) => save({ activity })} />
    case 'injuries': return (
      <ListAnswer options={INJURY_AREAS} label="Injuries" items={p.injuries} notes={p.injury_notes} none="Nothing, I’m good"
        placeholder="Anything else? e.g. bad left knee" onSave={(injuries, injury_notes) => save({ injuries, injury_notes })} />
    )
    case 'diet': return <ChoiceList label="Diet" options={DIETS} value={p.diet} onPick={(diet) => save({ diet })} />
    case 'allergies': return (
      <ListAnswer options={ALLERGENS} label="Allergies" items={p.allergies} notes={p.food_notes} none="None"
        placeholder="Anything else? e.g. can’t stand olives" onSave={(allergies, food_notes) => save({ allergies, food_notes })} />
    )
    case 'contact': return <ContactAnswer p={p} save={save} />
    case 'done': return <DoneAnswer ctx={ctx} />
  }
}

function Form({ onSubmit, error, children, action = 'Next' }: { onSubmit: () => void; error?: string; children: ReactNode; action?: string }) {
  return (
    <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); onSubmit() }}>
      {children}
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      <Button type="submit" variant="primary" className="w-full">{action}</Button>
    </form>
  )
}

function NameAnswer({ p, save }: { p: Profile; save: Save }) {
  const [name, setName] = useState(p.name === DEFAULT_NAME ? '' : p.name)
  const [error, setError] = useState('')
  return (
    <Form error={error} onSubmit={() => (name.trim() ? void save({ name: name.trim() }) : setError('Give me something to call you. A nickname works.'))}>
      <TextInput className="!bg-zinc-800" aria-label="Your name" placeholder="Your name" autoComplete="given-name" maxLength={40}
        value={name} onChange={(e) => setName(e.target.value)} />
    </Form>
  )
}

function AgeAnswer({ ctx, save }: { ctx: InterviewContext; save: Save }) {
  const known = currentAge(ctx.profile, ctx.now)
  const [age, setAge] = useState(known === null ? '' : String(known))
  const [error, setError] = useState('')
  function submit() {
    const n = parseAge(age)
    if (n === null) return setError(`Enter an age from ${MIN_AGE} to ${MAX_AGE}, or skip.`)
    void save(n === known ? {} : { age: n, age_at: Date.now() })
  }
  return (
    <Form error={error} onSubmit={submit}>
      <TextInput className="!bg-zinc-800" aria-label="Your age" placeholder="Age" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value)} />
    </Form>
  )
}

function BodyAnswer({ ctx, save }: { ctx: InterviewContext; save: Save }) {
  const { profile: p, weight: last } = ctx
  const [unit, setUnit] = useState<Unit>(p.unit)
  const [height, setHeight] = useState<number | null | 'invalid'>(p.height_cm)
  const prefill = last && last.unit === unit ? String(last.weight) : ''
  const [weight, setWeight] = useState(prefill)
  const [error, setError] = useState('')
  async function submit() {
    if (height === 'invalid') return setError('That height doesn’t look right.')
    const w = weight.trim() ? parseWeight(weight, unit) : null
    if (weight.trim() && w === null) return setError(`That weight doesn’t look right in ${unit}.`)
    // An unchanged weight isn't a new weigh-in.
    if (w !== null && !(last && last.weight === w && last.unit === unit)) await logBodyWeight(p.id, Date.now(), w, unit)
    await save({ height_cm: height, unit })
  }
  return (
    <Form error={error} onSubmit={submit}>
      <UnitToggle unit={unit} labels={{ lb: 'Feet and pounds', kg: 'Centimeters and kilos' }} onChange={(u) => { setUnit(u); setWeight(last?.unit === u ? String(last.weight) : '') }} />
      <HeightInput key={unit} unit={unit} cm={typeof height === 'number' ? height : null} onChange={setHeight} />
      <TextInput className="!bg-zinc-800" aria-label={`Weight in ${unit}`} placeholder={`Weight, ${unit}`} inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
    </Form>
  )
}

function GoalWeightAnswer({ p, save }: { p: Profile; save: Save }) {
  const unit = p.goal_weight_unit ?? p.unit
  const [weight, setWeight] = useState(p.goal_weight === null ? '' : String(p.goal_weight))
  const [error, setError] = useState('')
  function submit() {
    const w = parseWeight(weight, unit)
    if (w === null) return setError(`Enter a weight in ${unit}, or skip.`)
    if (goalTooLow(w, unit, p.height_cm)) return setError('That’s under the healthy range for your height, so I won’t aim for it. Pick something higher, or talk it over with a doctor.')
    void save({ goal_weight: w, goal_weight_unit: unit })
  }
  return (
    <Form error={error} onSubmit={submit}>
      <TextInput className="!bg-zinc-800" aria-label={`Goal weight in ${unit}`} placeholder={`Goal weight, ${unit}`} inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
    </Form>
  )
}

function ListAnswer({ options, label, items, notes, none, placeholder, onSave }: {
  options: string[]; label: string; items: string[] | null; notes: string; none: string; placeholder: string
  onSave: (items: string[], notes: string) => void
}) {
  const [sel, setSel] = useState<string[]>(items ?? [])
  const [text, setText] = useState(notes)
  const empty = sel.length === 0 && !text.trim()
  return (
    <Form action={empty ? none : 'Next'} onSubmit={() => onSave(sel, text.trim())}>
      <MultiChips label={label} options={options} value={sel} onChange={setSel} />
      <TextInput className="!bg-zinc-800" aria-label={`${label}, anything else`} placeholder={placeholder} maxLength={200} value={text} onChange={(e) => setText(e.target.value)} />
    </Form>
  )
}

function ContactAnswer({ p, save }: { p: Profile; save: Save }) {
  const [email, setEmail] = useState(p.email ?? '')
  const [phone, setPhone] = useState(p.phone ?? '')
  const [error, setError] = useState('')
  function submit() {
    if (email.trim() && !validEmail(email)) return setError('That email doesn’t look right.')
    if (phone.trim() && !validPhone(phone)) return setError('That number doesn’t look right.')
    void save({ email: email.trim() || null, phone: phone.trim() || null })
  }
  return (
    <Form error={error} onSubmit={submit}>
      <TextInput className="!bg-zinc-800" type="email" aria-label="Email" placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <TextInput className="!bg-zinc-800" type="tel" aria-label="Phone number" placeholder="Phone number" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
    </Form>
  )
}

function DoneAnswer({ ctx }: { ctx: InterviewContext }) {
  const { profile: p } = ctx
  const [program, setProgram] = useState<'full_body' | 'ppl_ul'>(() => suggestedProgram(p))
  const [busy, setBusy] = useState(false)
  const isNew = picksProgram(ctx)
  async function finish() {
    setBusy(true)
    if (isNew) {
      const splitId = program === 'full_body' ? await ensureBeginnerProgram()
        : (await db.splits.filter((s) => s.name === DEFAULT_SPLIT_NAME).first())?.id
      if (splitId !== undefined) await setActiveSplit(p.id, splitId)
    }
    await updateProfile(p.id, { interview_done_at: Date.now(), interview_step: null, interview_later_at: null })
    window.location.hash = '#/'
  }
  return (
    <div className="space-y-3">
      {isNew && (
        <>
          <ChoiceList label="Starting program" value={program} onPick={setProgram} options={[
            { value: 'full_body', label: 'Full body, A and B days', note: 'Two workouts you alternate, with form tips on every lift' },
            { value: 'ppl_ul', label: 'Push, Pull, Legs, Upper, Lower', note: 'Five workouts in rotation, more work for each muscle' },
          ]} />
          {p.equipment !== null && p.equipment !== 'full_gym' && (
            <p className="text-sm text-zinc-400">Some of these lifts use gym machines. Tap Swap during a workout to trade one for something you have.</p>
          )}
        </>
      )}
      <Button variant="primary" className="w-full" disabled={busy} onClick={finish}>Let’s get to work</Button>
    </div>
  )
}
