import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { BarbellArt } from '../components/BarbellArt'
import { BackupPanel, TransferPanel } from '../components/DataSection'
import { ColorPanel, FeaturePanel, LayoutPanel, Switch } from '../components/LookSection'
import { Page } from '../components/Page'
import { ReminderPanel } from '../components/ReminderSection'
import { selectOnTap } from '../components/selectOnTap'
import { Sheet } from '../components/Sheet'
import { BackLink, Button, TextInput } from '../components/ui'
import { useActiveProfile } from '../db/profile'
import { updateProfile } from '../db/repo'
import { setSetting, useLoadedSettings, type AppSettings } from '../db/settings'
import { requestPersistentStorage } from '../db/storage'
import type { Profile, Unit } from '../db/types'
import { fmtDate } from '../format'
import { featuresLabel, fitsSearch, readWhole, restLabel, soundsLabel } from '../logic/settingsList'
import { layoutOf, themeOf } from '../logic/theme'

const ICONS = {
  weight: 'M2 10v4m3-8v12m3-10v8m0-4h8m0-4v8m3-10v12m3-8v4',
  trend: 'M3 19h18M3 15l6-7 4 5 8-9M15 4h6v6',
  time: 'M20 14a8 8 0 1 1-16 0a8 8 0 1 1 16 0M10 2h4m-2 4V2m6 6 2-2m-8 8 3-4',
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
  warn: 'M12 4 2.8 20h18.4zM12 10v4.5M12 17.3v.01',
  body: 'M12 7a2.3 2.3 0 1 0 0-4.6A2.3 2.3 0 0 0 12 7zM5 10.5q7-3 14 0M9 10v11m6-11v11M9 15h6',
  color: 'M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3z',
  layout: 'M4 4h16v7H4zM4 15h16M4 19.5h10',
  person: 'M16 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0M4 21v-2a8 6 0 0 1 16 0v2',
  food: 'M4 3v6q0 3 3 3t3-3V3M7 3v18M19 21V3q-5 2-5 11h5',
  coach: 'M3 5q0-2 2-2h14q2 0 2 2v10q0 2-2 2H9l-6 4zM7 8h10M7 12h6',
  simple: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6l1.5 1.5h-15zM10 21h4',
  heart: 'M12 21Q-2 11 4 5Q8 1 12 6Q16 1 20 5Q26 11 12 21M6 12h3l2-3 2 6 2-3h3',
  backup: 'M4 7a9 9 0 1 1-1 9M3 3v6h6M12 17V8m-4 4 4-4 4 4',
  swap: 'M3 7h17l-4-4M21 17H4l4 4',
  lock: 'M6 10.5h12V20H6zM8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3',
  shield: 'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM9 12l2 2 4-5',
}

/** One line in Settings. It opens the page at `href`, or its own panel here. */
interface Item {
  id: string; name: string; icon: keyof typeof ICONS
  /** other words people may search for */
  words: string
  value?: string; href?: string
}
interface Group { name: string; items: Item[] }

function groupsFor(s: AppSettings, unit: Unit, stored: boolean | null): Group[] {
  const [upper, lower] = unit === 'lb' ? [s.incUpperLb, s.incLowerLb] : [s.incUpperKg, s.incLowerKg]
  return [
    { name: 'Training', items: [
      { id: 'weight-step', name: 'Weight step', icon: 'weight', words: 'plates jump plus minus buttons', value: `${unit === 'lb' ? s.stepLb : s.stepKg} ${unit}` },
      { id: 'progression', name: 'Progression', icon: 'trend', words: 'upper lower body increment increase', value: `${upper} / ${lower} ${unit}` },
      { id: 'rest', name: 'Rest timer', icon: 'time', words: 'default seconds minutes break', value: restLabel(s.defaultRest) },
      { id: 'sounds', name: 'Sounds', icon: 'sound', words: 'beep ding rest set timer', value: soundsLabel(s) },
      { id: 'reps', name: 'Rep warning', icon: 'warn', words: 'high reps limit warn above', value: `Above ${s.highRepLimit}` },
      { id: 'secondary', name: 'Secondary muscles', icon: 'body', words: 'weekly sets volume count', value: `${s.secondaryWeight} of a set` },
    ] },
    { name: 'Look', items: [
      { id: 'colors', name: 'Colors', icon: 'color', words: 'theme dark look iron red chalk fieldhouse', value: themeOf(s.theme).name },
      { id: 'train-screen', name: 'Train screen', icon: 'layout', words: 'home layout overview exercise list look', value: layoutOf(s.trainLayout).name },
    ] },
    { name: 'Preferences', items: [
      { id: 'profile', name: 'Profile', icon: 'person', words: 'name age height goal training', href: '#/profile' },
      { id: 'food', name: 'Food targets', icon: 'food', words: 'macros calories protein nutrition', href: '#/food/targets' },
      ...(s.showCoach ? [{ id: 'coach', name: 'Coach options', icon: 'coach', words: 'chat ai assistant shea memory', href: '#/coach/options' } as const] : []),
      { id: 'features', name: 'Keep it simple', icon: 'simple', words: 'strictly business my gym turn off coach shea features player coins', value: featuresLabel(s) },
      { id: 'reminder', name: 'Gym reminder', icon: 'bell', words: 'calendar notification days time' },
    ] },
    { name: 'Data and privacy', items: [
      { id: 'health', name: 'Health data', icon: 'heart', words: 'apple health sleep steps heart permissions', href: '#/health' },
      { id: 'backup', name: 'Backup and restore', icon: 'backup', words: 'save history json file', value: s.lastBackupAt ? fmtDate(s.lastBackupAt) : 'Never' },
      { id: 'transfer', name: 'Import and export', icon: 'swap', words: 'csv files hevy spreadsheet' },
      { id: 'storage', name: 'Storage protection', icon: 'lock', words: 'protect my data home screen', value: stored === null ? undefined : stored ? 'On' : 'Off' },
      { id: 'privacy', name: 'Privacy and safety', icon: 'shield', words: 'policy data doctor', href: '#/privacy' },
    ] },
  ]
}

const UNITS = [{ id: 'lb', label: 'Pounds · lb' }, { id: 'kg', label: 'Kilograms · kg' }] as const

/** `open` is the panel to start with, for links like #/settings/features. */
export function Settings({ open }: { open?: string }) {
  const settings = useLoadedSettings()
  const profile = useActiveProfile()
  const [shown, setShown] = useState<string | null>(open ?? null)
  const [saved, setSaved] = useState('')
  const [stored, setStored] = useState<boolean | null>(null)
  const sheet = useRef<HTMLDialogElement>(null)
  const units = useRef<HTMLDivElement>(null)
  useEffect(() => {
    navigator.storage?.persisted?.().then(setStored).catch(() => setStored(false))
  }, [])
  // Panels start from the saved values, so wait for them rather than show (and maybe save) the defaults.
  if (!settings || !profile) return null

  const unit = profile.unit
  const groups = groupsFor(settings, unit, stored)
  const item = groups.flatMap((g) => g.items).find((i) => i.id === shown && !i.href)
  const close = () => sheet.current?.close()
  const done = () => { setSaved(`${item?.name} saved.`); close() }
  const toUnits = () => { close(); units.current?.querySelector<HTMLElement>('[aria-pressed=true]')?.focus() }

  return (
    <Page title="Settings" back={<BackLink href="#/more">More</BackLink>} action={(
      <button type="button" aria-label="Search settings" onClick={() => setShown('search')}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-raised active:bg-control">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden><path d="M18 10a8 8 0 1 1-16 0a8 8 0 1 1 16 0M16 16l6 6" /></svg>
      </button>
    )}>
      <section aria-label="Weight units" className="relative isolate overflow-hidden rounded-3xl border border-line bg-linear-135 from-hero to-raised p-4">
        <BarbellArt className="absolute top-0 -right-3 -z-10 h-[5.5rem] w-32 min-[390px]:-right-1" />
        <h2 className="text-lg font-semibold">Weight units</h2>
        <p className="text-sm text-dim">For new sets.<br />Past sets keep theirs.</p>
        <div ref={units} role="group" aria-label="Weight units" className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-ink p-1">
          {UNITS.map((u) => (
            <button key={u.id} type="button" aria-pressed={unit === u.id} onClick={() => updateProfile(profile.id, { unit: u.id })}
              className={`min-h-11 rounded-xl px-1 text-[15px] font-medium ${unit === u.id ? 'bg-accent text-on-accent' : 'text-dim active:bg-raised'}`}>{u.label}</button>
          ))}
        </div>
      </section>

      {groups.map((g) => (
        <section key={g.name} aria-label={g.name} className="mt-5">
          <h2 className="px-1 pb-2 text-sm font-medium text-dim">{g.name}</h2>
          <Lines items={g.items} onOpen={setShown} />
        </section>
      ))}
      <p role="status" className="sr-only">{saved}</p>

      {(item || shown === 'search') && (
        <Sheet ref={sheet} id={shown!} title={item?.name ?? 'Find a setting'} tall={!item} onClose={() => setShown(null)}>
          {item ? <Panel id={item.id} settings={settings} profile={profile} stored={stored} onStored={setStored} onCancel={close} onDone={done} />
            : <Search groups={groups} onOpen={setShown} onUnits={toUnits} />}
        </Sheet>
      )}
    </Page>
  )
}

function Lines({ items, onOpen }: { items: Item[]; onOpen: (id: string) => void }) {
  const line = 'flex min-h-15 w-full items-center gap-3 px-3.5 py-2 text-left active:bg-control focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-soft'
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-raised">
      {items.map((i) => {
        const inside = <>
          <svg viewBox="0 0 24 24" className="h-[21px] w-[21px] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICONS[i.icon]} /></svg>
          <span className="min-w-0 flex-1 text-[15px] font-medium">{i.name}</span>
          {i.value && <span className="max-w-[45%] text-right text-sm text-dim tabular-nums">{i.value}</span>}
          <span aria-hidden className="text-dim">›</span>
        </>
        return <li key={i.id}>{i.href ? <a href={i.href} className={line}>{inside}</a> : <button type="button" className={line} onClick={() => onOpen(i.id)}>{inside}</button>}</li>
      })}
    </ul>
  )
}

const UNIT_ITEM: Item = { id: 'units', name: 'Weight units', icon: 'weight', words: 'lb kg pounds kilograms' }

function Search({ groups, onOpen, onUnits }: { groups: Group[]; onOpen: (id: string) => void; onUnits: () => void }) {
  const [typed, setTyped] = useState('')
  const found = [UNIT_ITEM, ...groups.flatMap((g) => g.items)].filter((i) => fitsSearch(i, typed))
  return <>
    <TextInput type="search" aria-label="Search settings" placeholder="Try timer or backup" autoComplete="off" enterKeyHint="search"
      className="mt-3 mb-4 !bg-ink" value={typed} onChange={(e) => setTyped(e.target.value)} />
    {found.length > 0 ? <div className="-mx-3.5"><Lines items={found} onOpen={(id) => (id === UNIT_ITEM.id ? onUnits() : onOpen(id))} /></div>
      : <p role="status" className="py-4 text-dim">No matching settings</p>}
  </>
}

/** What a line opens. Numbers wait for Apply, so Cancel really cancels. Looks and switches show at once, as before. */
function Panel({ id, settings: s, profile, stored, onStored, onCancel, onDone }: {
  id: string; settings: AppSettings; profile: Profile; stored: boolean | null
  onStored: (on: boolean) => void; onCancel: () => void; onDone: () => void
}) {
  const unit = profile.unit
  const form = { settings: s, onCancel, onDone }
  switch (id) {
    case 'weight-step': return (
      <PickForm {...form} note="How much each tap of the weight buttons adds or takes off."
        fields={[unit === 'lb' ? { label: 'Weight per tap, lb', k: 'stepLb', options: [1, 2.5, 5] } : { label: 'Weight per tap, kg', k: 'stepKg', options: [0.5, 1, 1.25, 2.5] }]} />
    )
    case 'progression': return (
      <PickForm {...form} note="Suggested when every working set last time hit the top of the rep range."
        fields={unit === 'lb'
          ? [{ label: 'Upper body, lb', k: 'incUpperLb', options: [2.5, 5, 10] }, { label: 'Lower body, lb', k: 'incLowerLb', options: [5, 10, 20] }]
          : [{ label: 'Upper body, kg', k: 'incUpperKg', options: [1, 2.5, 5] }, { label: 'Lower body, kg', k: 'incLowerKg', options: [2.5, 5, 10] }]} />
    )
    case 'secondary': return (
      <PickForm {...form} note="How much a set counts in weekly sets for the muscles that only help."
        fields={[{ label: 'Part of a set', k: 'secondaryWeight', options: [0, 0.25, 0.5, 0.75, 1] }]} />
    )
    case 'rest': return (
      <NumberForm {...form} k="defaultRest" label="Seconds" min={15} max={600}
        note="Your default rest between sets. An exercise with its own rest time keeps it; change those in Exercises." />
    )
    case 'reps': return (
      <NumberForm {...form} k="highRepLimit" label="Reps" min={1} max={50} note="Warns you when a working set goes above this many reps." />
    )
    case 'sounds': return <>
      <Switch label="Beep when rest ends" on={s.restSound} onChange={(on) => setSetting('restSound', on)} />
      <Switch label="Ding when you tick off a set" on={s.setSound} onChange={(on) => setSetting('setSound', on)} />
    </>
    case 'colors': return <ColorPanel />
    case 'train-screen': return <LayoutPanel />
    case 'features': return <FeaturePanel />
    case 'reminder': return <ReminderPanel />
    case 'backup': return <BackupPanel />
    case 'transfer': return <TransferPanel />
    case 'storage': return (
      <div className="mt-1 space-y-3">
        <p className="text-soft">Storage protection: <strong>{stored === null ? 'checking…' : stored ? 'on' : 'off'}</strong></p>
        {stored === false && <Button className="w-full" onClick={async () => onStored(await requestPersistentStorage())}>Protect my data</Button>}
        <p className="text-sm text-dim">On iPhone, add the app to your Home Screen (Share → Add to Home Screen) so Safari keeps your data.</p>
      </div>
    )
    default: return null
  }
}

type NumberKey = { [K in keyof AppSettings]: AppSettings[K] extends number ? K : never }[keyof AppSettings]
interface FormProps { settings: AppSettings; note: string; onCancel: () => void; onDone: () => void }

function ApplyForm({ note, onCancel, onSubmit, children }: { note: string; onCancel: () => void; onSubmit: () => void; children: ReactNode }) {
  return (
    <form noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit() }}>
      <p className="mt-1 mb-4 text-dim">{note}</p>
      {children}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary">Apply</Button>
      </div>
    </form>
  )
}

function PickForm({ settings, note, fields, onCancel, onDone }: FormProps & { fields: { label: string; k: NumberKey; options: number[] }[] }) {
  const [picked, setPicked] = useState<Partial<Record<NumberKey, number>>>({})
  async function apply() {
    for (const { k } of fields) {
      const v = picked[k]
      if (v !== undefined && v !== settings[k]) await setSetting(k, v)
    }
    onDone()
  }
  return (
    <ApplyForm note={note} onCancel={onCancel} onSubmit={apply}>
      <div className="space-y-4">
        {fields.map(({ label, k, options }) => (
          <div key={k} role="group" aria-label={label}>
            <span className="mb-1.5 block text-sm">{label}</span>
            <div className="flex gap-1.5">
              {options.map((v) => {
                const on = (picked[k] ?? settings[k]) === v
                return <button key={v} type="button" aria-pressed={on} onClick={() => setPicked({ ...picked, [k]: v })}
                  className={`h-12 min-w-0 flex-1 rounded-xl tabular-nums ${on ? 'bg-soft font-semibold text-ink' : 'bg-control active:bg-line'}`}>{v}</button>
              })}
            </div>
          </div>
        ))}
      </div>
    </ApplyForm>
  )
}

function NumberForm({ settings, note, k, label, min, max, onCancel, onDone }: FormProps & { k: NumberKey; label: string; min: number; max: number }) {
  const [typed, setTyped] = useState(String(settings[k]))
  const [wrong, setWrong] = useState(false)
  async function apply() {
    const n = readWhole(typed, min, max)
    if (n === null) return setWrong(true)
    if (n !== settings[k]) await setSetting(k, n)
    onDone()
  }
  return (
    <ApplyForm note={note} onCancel={onCancel} onSubmit={apply}>
      <label className="flex items-center justify-between gap-4">
        <span>{label}</span>
        <TextInput inputMode="numeric" autoComplete="off" enterKeyHint="done" aria-invalid={wrong} aria-describedby={wrong ? 'number-error' : undefined}
          className="!w-28 !bg-ink text-center tabular-nums" value={typed} {...selectOnTap}
          onChange={(e) => { setTyped(e.target.value); setWrong(false) }} />
      </label>
      {wrong && <p id="number-error" role="alert" className="mt-2 text-sm text-mark">Enter a whole number from {min} to {max}.</p>}
    </ApplyForm>
  )
}
