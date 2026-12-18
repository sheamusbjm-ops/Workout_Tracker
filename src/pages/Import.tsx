import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { getActiveProfile } from '../db/profile'
import { commitImport, planImport, type ImportPlan, type ImportResult } from '../db/hevyImport'
import { parseHevyCsv, type HevyFlag } from '../logic/import/hevy'
import { isHevyMeasurementCsv, parseHevyMeasurements } from '../logic/import/measurements'
import { importMeasurements } from '../db/bodyweight'
import { Page } from '../components/Page'
import { BackLink, Button } from '../components/ui'
import { fmtDate, plural } from '../format'

export function Import() {
  const [plan, setPlan] = useState<ImportPlan | null>(null)
  const [flags, setFlags] = useState<HevyFlag[]>([])
  const [days, setDays] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [onlyGuessed, setOnlyGuessed] = useState(true)
  const split = useLiveQuery(async () => {
    const profile = await getActiveProfile()
    const labels = profile?.split_id ? (await db.split_days.where('split_id').equals(profile.split_id).sortBy('position')).map((d) => d.label) : []
    return { profile, labels }
  }, [])

  async function onFile(file: File) {
    setError(''); setResult(null); setNote('')
    try {
      const text = await file.text()
      if (isHevyMeasurementCsv(text)) {
        if (!split?.profile) return
        const r = await importMeasurements(split.profile.id, parseHevyMeasurements(text))
        setNote(`Bodyweight: added ${r.added} ${r.added === 1 ? 'entry' : 'entries'}, skipped ${r.skipped} already logged.`)
        return
      }
      const parsed = parseHevyCsv(text)
      const p = await planImport(parsed)
      setPlan(p); setFlags(parsed.flags)
      setDays(Object.fromEntries(p.workouts.map((w) => [w.workout.key, w.classification.guess])))
    } catch (e) { setError((e as Error).message) }
  }

  async function run() {
    if (!plan || !split?.profile) return
    setBusy(true)
    try {
      setResult(await commitImport(plan, split.profile.id, (k) => days[k] || null))
      setPlan(null)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  const fresh = plan?.workouts.filter((w) => !w.exists) ?? []
  const shown = onlyGuessed ? fresh.filter((w) => w.classification.reason !== 'title+muscles') : fresh
  const labels = split?.labels ?? []

  return (
    <Page title="Import from Hevy" back={<BackLink href="#/settings">Settings</BackLink>}>
      {!plan && !result && (
        <>
          <p className="mb-4 text-slate-300">
            In Hevy: Profile → Settings → Export &amp; Import Data → Export workouts. Then pick the <code>workout_data.csv</code> file here (or <code>measurement_data.csv</code> for bodyweight).
            Importing again later only adds workouts that aren’t here yet.
          </p>
          <label className="flex min-h-14 cursor-pointer items-center justify-center rounded-xl bg-green-500 font-semibold text-slate-950">
            Choose CSV file
            <input type="file" accept=".csv,text/csv" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void onFile(f) }} />
          </label>
        </>
      )}
      {error && <p className="mt-3 text-red-400">{error}</p>}
      {note && <p role="status" className="mt-3 text-green-300">{note} <a className="underline" href="#/progress/body">View</a></p>}

      {plan && (
        <div className="space-y-4">
          <div className="rounded-xl bg-slate-800 p-4">
            <p><strong>{plural(fresh.length, 'new workout')}</strong> to add, {plan.workouts.length - fresh.length} already imported (will be skipped).</p>
            <p className="text-sm text-slate-400">{plural(plan.setCount, 'set')} in the file · {plural(plan.unmatched.length, 'exercise')} not in the library yet</p>
            {plan.unmatched.length > 0 && (
              <details className="mt-2 text-sm"><summary className="cursor-pointer text-slate-300">New exercises (you’ll set their muscles after import)</summary>
                <ul className="mt-1 list-disc pl-5 text-slate-400">{plan.unmatched.map((u) => <li key={u}>{u}</li>)}</ul>
              </details>
            )}
            {flags.length > 0 && (
              <details className="mt-2 text-sm"><summary className="cursor-pointer text-amber-300">{plural(flags.length, 'flagged row')}</summary>
                <ul className="mt-1 list-disc pl-5 text-slate-400">{flags.map((f, i) => <li key={i}>Row {f.row}: {f.reason}</li>)}</ul>
              </details>
            )}
          </div>

          {fresh.length > 0 && (
            <>
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Check the split days</h2>
                <button type="button" className="text-sm text-green-400" onClick={() => setOnlyGuessed(!onlyGuessed)}>
                  {onlyGuessed ? `Show all ${fresh.length}` : 'Only guessed ones'}
                </button>
              </div>
              <p className="-mt-2 text-sm text-slate-400">
                Days were guessed from each workout’s muscles, using the title as a hint. {onlyGuessed && 'Showing the ones the title didn’t confirm.'}
              </p>
              <ul className="space-y-2">
                {shown.map(({ workout: w, classification: c }) => (
                  <li key={w.key} className="flex items-center gap-2 rounded-xl bg-slate-800 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate">{w.title}</p>
                      <p className="truncate text-xs text-slate-400">{fmtDate(w.start)} · {w.exercises.map((e) => e.title).join(', ')}</p>
                    </div>
                    <select aria-label={`Split day for ${w.title} on ${fmtDate(w.start)}`} value={days[w.key] ?? ''}
                      className={`min-h-11 rounded-lg px-2 ${c.reason === 'title+muscles' ? 'bg-slate-700' : 'bg-amber-600/30'}`}
                      onChange={(e) => setDays({ ...days, [w.key]: e.target.value })}>
                      {labels.map((l) => <option key={l} value={l}>{l}</option>)}
                      {!labels.includes(c.guess) && <option value={c.guess}>{c.guess} (not in split)</option>}
                      <option value="">None</option>
                    </select>
                  </li>
                ))}
                {shown.length === 0 && <li className="text-sm text-slate-400">Every title matched its muscles. Tap “Show all” to review anyway.</li>}
              </ul>
            </>
          )}
          <div className="flex gap-2">
            <Button variant="primary" className="flex-1" disabled={busy || fresh.length === 0} onClick={run}>
              {busy ? 'Importing…' : `Import ${plural(fresh.length, 'workout')}`}
            </Button>
            <Button onClick={() => setPlan(null)}>Cancel</Button>
          </div>
        </div>
      )}

      {result && (
        <div className="space-y-3 rounded-xl bg-slate-800 p-4">
          <p className="text-lg font-semibold">Import finished</p>
          <p>Added {plural(result.added, 'workout')} ({plural(result.sets, 'set')}), skipped {result.skipped} already imported, {plural(flags.length, 'flagged row')}.</p>
          {result.newExercises > 0 && (
            <a href="#/exercises/unmapped" className="flex min-h-12 items-center justify-center rounded-xl bg-amber-500 font-semibold text-slate-950">
              Set muscles for {plural(result.newExercises, 'new exercise')}
            </a>
          )}
          <a href="#/exercises/merge" className="flex min-h-12 items-center justify-center rounded-xl bg-slate-700">Merge near-duplicate exercises</a>
          <a href="#/history" className="flex min-h-12 items-center justify-center rounded-xl bg-slate-700">See history</a>
          <Button className="w-full" onClick={() => setResult(null)}>Import another file</Button>
        </div>
      )}
    </Page>
  )
}
