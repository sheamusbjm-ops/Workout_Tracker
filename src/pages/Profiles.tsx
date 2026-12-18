import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { ensureBeginnerProgram } from '../db/beginner'
import { getActiveProfile, setActiveProfile } from '../db/profile'
import { createProfile, deleteProfile, updateProfile } from '../db/repo'
import type { Unit } from '../db/types'
import { Page } from '../components/Page'
import { BackLink, Button, Label, TextInput } from '../components/ui'
import { plural } from '../format'

export function Profiles() {
  const data = useLiveQuery(async () => {
    const active = await getActiveProfile()
    const profiles = await db.profiles.toArray()
    const splits = await db.splits.toArray()
    const counts = await Promise.all(profiles.map((p) => db.workouts.where('profile_id').equals(p.id).count()))
    return { active, profiles: profiles.map((p, i) => ({ ...p, workouts: counts[i] })), splits }
  }, [])
  const [name, setName] = useState('')
  const [unit, setUnit] = useState<Unit>('lb')
  const [program, setProgram] = useState<'beginner' | 'same' | 'none'>('beginner')
  if (!data) return null
  const { active, profiles, splits } = data

  async function add() {
    const splitId = program === 'beginner' ? await ensureBeginnerProgram()
      : program === 'same' ? active?.split_id ?? null : null
    const id = await createProfile(name, unit, splitId)
    await setActiveProfile(id)
    setName('')
    window.location.hash = '#/'
  }

  return (
    <Page title="Lifters" back={<BackLink href="#/">Train</BackLink>}>
      <p className="mb-3 text-sm text-slate-400">Each lifter has their own history, split and units on this phone.</p>
      <ul className="space-y-3">
        {profiles.map((p) => (
          <li key={p.id} className={`rounded-xl p-4 ${p.id === active?.id ? 'bg-green-900/40 ring-1 ring-green-500' : 'bg-slate-800'}`}>
            <div className="flex items-center gap-2">
              <TextInput defaultValue={p.name} aria-label="Name" key={`${p.id}-${p.name}`} className="flex-1"
                onBlur={(e) => e.target.value.trim() && e.target.value !== p.name && updateProfile(p.id, { name: e.target.value.trim() })} />
              {p.id === active?.id
                ? <span className="px-2 text-sm text-green-400">Active</span>
                : <Button variant="primary" onClick={async () => { await setActiveProfile(p.id); window.location.hash = '#/' }}>Switch</Button>}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <select aria-label="Units" value={p.unit} onChange={(e) => updateProfile(p.id, { unit: e.target.value as Unit })}
                className="min-h-11 rounded-lg bg-slate-700 px-2">
                <option value="lb">Pounds (lb)</option><option value="kg">Kilograms (kg)</option>
              </select>
              <select aria-label="Split" value={p.split_id ?? ''} className="min-h-11 rounded-lg bg-slate-700 px-2"
                onChange={(e) => updateProfile(p.id, { split_id: e.target.value ? Number(e.target.value) : null })}>
                {splits.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                <option value="">No split</option>
              </select>
            </div>
            <div className="mt-2 flex items-center justify-between text-sm text-slate-400">
              <span>{plural(p.workouts, 'workout')}</span>
              {profiles.length > 1 && (
                <button type="button" className="text-red-400"
                  onClick={async () => {
                    if (!confirm(`Delete ${p.name} and their ${plural(p.workouts, 'workout')}? Back up first if unsure.`)) return
                    if (p.id === active?.id) await setActiveProfile(profiles.find((x) => x.id !== p.id)!.id)
                    await deleteProfile(p.id)
                  }}>Delete</button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <section className="mt-6 space-y-3 rounded-xl bg-slate-800 p-4">
        <h2 className="text-lg font-semibold">Add a lifter</h2>
        <label className="block"><Label>Name</Label><TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ryan" /></label>
        <div className="grid grid-cols-2 gap-2">
          {(['lb', 'kg'] as const).map((u) => (
            <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)}
              className={`h-11 rounded-lg ${unit === u ? 'bg-green-500 text-slate-950' : 'bg-slate-700'}`}>{u}</button>
          ))}
        </div>
        <div className="space-y-2">
          {([
            ['beginner', 'Beginner program', 'Full body A/B, 3 days a week, with form tips and add-weight prompts'],
            ['same', 'Same split as you', active ? `Starts on your current split` : ''],
            ['none', 'Set it up later', 'Pick or build a split afterwards'],
          ] as const).map(([v, title, sub]) => (
            <button key={v} type="button" aria-pressed={program === v} onClick={() => setProgram(v)}
              className={`block w-full rounded-lg p-3 text-left ${program === v ? 'bg-green-500/20 ring-1 ring-green-500' : 'bg-slate-700'}`}>
              <span className="block">{title}</span><span className="text-sm text-slate-400">{sub}</span>
            </button>
          ))}
        </div>
        <Button variant="primary" className="w-full" disabled={!name.trim()} onClick={add}>Add and switch</Button>
      </section>
    </Page>
  )
}
