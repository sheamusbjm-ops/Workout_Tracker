import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { db } from '../db/db'
import { getHealthDays, HEALTH_KINDS, saveHealthImport, type HealthImportResult, type HealthKind } from '../db/health'
import { connectHealth, HealthSyncError, removeHealthData, stopHealthSync } from '../db/healthSync'
import { getActiveProfile } from '../db/profile'
import { useSettings } from '../db/settings'
import { Page } from '../components/Page'
import { BackLink, Button } from '../components/ui'
import { fmtWeight, plural } from '../format'
import { isNativeApp } from '../platform'
import { addDays, dayKey, dayToDate } from '../logic/day'
import { fmtMinutes, healthRead, type HealthMetric, type HealthRead } from '../logic/health'
import { readAppleHealth, type AppleHealthData } from '../logic/import/appleHealth'

const fmtDay = (day: string) => dayToDate(day).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

function found(data: AppleHealthData, kind: HealthKind): string[] {
  if (kind === 'weight') return data.weights.map((w) => w.day)
  const key = ({ sleep: 'sleep_min', steps: 'steps', resting_hr: 'resting_hr' } as const)[kind]
  return data.days.filter((d) => d[key] !== null).map((d) => d.day)
}
const KIND_LABELS: Record<HealthKind, [title: string, one: string]> = {
  weight: ['Weight and body fat', 'weigh-in'], sleep: ['Sleep', 'night'], steps: ['Steps', 'day'], resting_hr: ['Resting heart rate', 'day'],
}

export function Health() {
  const { showCoach } = useSettings()
  const [today] = useState(() => dayKey(Date.now()))
  const [progress, setProgress] = useState<number | null>(null)
  const [data, setData] = useState<AppleHealthData | null>(null)
  const [kinds, setKinds] = useState<ReadonlySet<HealthKind>>(new Set(HEALTH_KINDS))
  const [result, setResult] = useState<HealthImportResult | null>(null)
  const [error, setError] = useState('')
  const native = isNativeApp()
  const { healthSyncAt } = useSettings()
  const saved = useLiveQuery(async () => {
    const profile = await getActiveProfile()
    if (!profile) return null
    const weights = await db.body_weights.where('profile_id').equals(profile.id).filter((w) => w.source === 'apple_health').sortBy('date')
    const [first, last] = await Promise.all([
      db.health_days.where('[profile_id+day]').between([profile.id, ''], [profile.id, '\uffff']).first(),
      db.health_days.where('[profile_id+day]').between([profile.id, ''], [profile.id, '\uffff']).last(),
    ])
    const recent = last ? await getHealthDays(profile.id, addDays(last.day, -40), last.day) : []
    return { profile, first: first?.day ?? null, last: last?.day ?? null, weight: weights.at(-1) ?? null, recent }
  }, [])
  if (!saved) return null
  const { profile, last, weight } = saved
  const has = last !== null || weight !== null

  async function open(file: File) {
    setError(''); setResult(null); setData(null); setProgress(0)
    try {
      const d = await readAppleHealth(file, setProgress)
      if (HEALTH_KINDS.every((k) => found(d, k).length === 0)) setError('That export has no weight, sleep, steps or resting heart rate in it.')
      else { setData(d); setKinds(new Set(HEALTH_KINDS.filter((k) => found(d, k).length > 0))) }
    } catch (e) { setError((e as Error).message) } finally { setProgress(null) }
  }
  async function save() {
    if (!data) return
    try {
      setResult(await saveHealthImport(profile.id, data, kinds))
      setData(null)
    } catch { setError('Saving didn’t work, so nothing was changed. Your phone may be low on storage.') }
  }
  async function sync() {
    setError(''); setResult(null); setProgress(0)
    try { setResult(await connectHealth(setProgress)) } catch (e) {
      console.error(e)
      setError(e instanceof HealthSyncError ? e.message : 'I couldn’t read Apple Health. Unlock your phone and try again.')
    } finally { setProgress(null) }
  }
  const toggle = (k: HealthKind) => { const s = new Set(kinds); if (!s.delete(k)) s.add(k); setKinds(s) }

  return (
    <Page title="Health data" back={<BackLink href="#/more">More</BackLink>}>
      <p className="mb-4 text-sm text-dim">
        {showCoach ? 'SHEA uses this in your weekly summary. It stays on this phone and is never sent to AI chat.'
          : 'Coach SHEA is turned off, so nothing uses this right now. It stays on this phone.'}
      </p>

      {error && <p role="alert" className="mb-4 rounded-xl bg-raised p-4 text-mark">{error}</p>}
      {result && (
        <div role="status" className="mb-4 rounded-xl bg-raised p-4">
          <p className="font-semibold">{!native ? 'Import finished' : result.days + result.weights + result.keptWeights > 0 ? 'Up to date with Apple Health' : 'Nothing to bring in yet'}</p>
          {native && result.days + result.weights + result.keptWeights === 0 ? (
            <p className="text-sm text-soft">
              Either Apple Health is empty or SHEA isn’t allowed to read it. To check, open Health, tap your picture, then Apps, then SHEA.
            </p>
          ) : <p className="text-sm text-soft">
            {plural(result.days, 'day')} of health data and {plural(result.weights, 'weigh-in')} saved.
            {result.keptWeights > 0 && ` On ${plural(result.keptWeights, 'day')} you had already logged a weight yourself, so I kept yours.`}
          </p>}
        </div>
      )}

      {data && (
        <section className="mb-4 space-y-3 rounded-xl bg-raised p-4">
          <h2 className="text-lg font-semibold">What should I bring in?</h2>
          {HEALTH_KINDS.map((k) => {
            const days = found(data, k)
            const [title, one] = KIND_LABELS[k]
            return (
              <label key={k} className={`flex min-h-12 items-center gap-3 ${days.length === 0 ? 'opacity-50' : ''}`}>
                <input type="checkbox" className="h-6 w-6 accent-accent" checked={kinds.has(k)} disabled={days.length === 0} onChange={() => toggle(k)} />
                <span>
                  <span className="block">{title}</span>
                  <span className="block text-sm text-dim">
                    {days.length === 0 ? 'None in this file' : `${plural(days.length, one)}, ${fmtDay(days[0])} to ${fmtDay(days[days.length - 1])}`}
                  </span>
                </span>
              </label>
            )
          })}
          <div className="flex gap-2">
            <Button variant="primary" className="flex-1" disabled={kinds.size === 0} onClick={save}>Import</Button>
            <Button onClick={() => setData(null)}>Cancel</Button>
          </div>
        </section>
      )}

      {has && !data && progress === null && (
        <section className="mb-4">
          <div className="grid grid-cols-2 gap-2">
            {last && <>
              <Metric title="Sleep" read={healthRead(saved.recent, 'sleep_min', addDays(last, -6), last)} metric="sleep_min" />
              <Metric title="Resting heart rate" read={healthRead(saved.recent, 'resting_hr', addDays(last, -6), last)} metric="resting_hr" />
              <Metric title="Steps a day" read={healthRead(saved.recent, 'steps', addDays(last, -6), last)} metric="steps" />
            </>}
            {weight && (
              <Card title={native ? 'Latest synced weight' : 'Latest imported weight'} value={`${fmtWeight(weight.weight)} ${weight.unit}`}
                note={<a className="text-soft" href="#/progress/body">See trend ›</a>} />
            )}
          </div>
          {last && (
            <p className="mt-2 text-xs text-dim">
              Averages for the 7 days up to {fmtDay(last)}, compared with the 4 weeks before.
              {!native && last < addDays(today, -7) && ' Import a new export to catch up.'}
            </p>
          )}
        </section>
      )}

      {progress !== null ? (
        <section role="status" className="rounded-xl bg-raised p-4">
          <p className="font-semibold">{native ? 'Reading Apple Health…' : 'Reading your export…'}</p>
          <p className="text-sm text-dim">{native ? 'The first time can take a minute.' : 'Years of watch data can take a minute.'} Keep this screen open.</p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-control">
            <div className="h-full rounded-full bg-soft" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        </section>
      ) : native ? (
        <section className="rounded-xl bg-raised p-4">
          <h2 className="text-lg font-semibold">{healthSyncAt === null ? 'Connect Apple Health' : 'Connected to Apple Health'}</h2>
          <p className="mt-2 text-sm text-soft">
            {healthSyncAt === null
              ? 'I’ll bring in up to 10 years of history, then catch up each time you open SHEA. iOS asks what you want to share.'
              : `Last synced ${new Date(healthSyncAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. I catch up each time you open SHEA.`}
          </p>
          <Button variant="primary" className="mt-4 w-full" onClick={sync}>{healthSyncAt === null ? 'Connect Apple Health' : 'Sync now'}</Button>
          {healthSyncAt !== null && <Button variant="ghost" className="mt-2 w-full" onClick={() => { setResult(null); void stopHealthSync() }}>Stop syncing</Button>}
          <p className="mt-3 text-xs text-dim">
            I only read weight, body fat, sleep, steps and resting heart rate, and I never write to Apple Health.
            Watches and rings show up if they share with Apple Health.
          </p>
        </section>
      ) : !data && (
        <section className="rounded-xl bg-raised p-4">
          <h2 className="text-lg font-semibold">{has ? 'Import a newer export' : 'Import from Apple Health'}</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-soft">
            <li>On your iPhone, open <strong>Health</strong> and tap your picture at the top.</li>
            <li>Tap <strong>Export All Health Data</strong>. It can take a few minutes.</li>
            <li>Choose <strong>Save to Files</strong>, then pick that file here.</li>
          </ol>
          <label className="mt-4 flex min-h-14 cursor-pointer items-center justify-center rounded-xl bg-accent font-semibold text-on-accent">
            Choose export.zip
            <input type="file" accept=".zip,.xml,application/zip,text/xml" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void open(f) }} />
          </label>
          <p className="mt-3 text-xs text-dim">
            I only read weight, body fat, sleep, steps and resting heart rate. Medical records and everything else in the file are skipped.
            Watches and rings show up if they share with Apple Health. Afterward you can delete the file from Files.
          </p>
        </section>
      )}

      {has && !data && progress === null && (
        <Button variant="ghost" className="mt-4 w-full !text-mark" onClick={async () => {
          if (!confirm(`Remove everything from Apple Health${healthSyncAt === null ? '' : ' and stop syncing'}? Weights you logged yourself stay.`)) return
          await removeHealthData(profile.id); setResult(null)
        }}>{native ? 'Remove health data from SHEA' : 'Remove imported health data'}</Button>
      )}
    </Page>
  )
}

function Card({ title, value, note }: { title: string; value: string; note: ReactNode }) {
  return (
    <div className="rounded-2xl bg-raised px-4 py-3">
      <p className="text-xs text-dim">{title}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      <p className="mt-0.5 text-xs text-dim">{note}</p>
    </div>
  )
}

function Metric({ title, read, metric }: { title: string; read: HealthRead | null; metric: HealthMetric }) {
  const show = (n: number) => (metric === 'sleep_min' ? fmtMinutes(n) : metric === 'steps' ? n.toLocaleString() : `${n} bpm`)
  if (!read) return <Card title={title} value="–" note="Not enough recent days" />
  const diff = read.usual === null ? null : read.average - read.usual
  const note = diff === null ? `Over ${read.days} days` : diff === 0 ? 'Same as usual' : `${show(Math.abs(diff))} ${diff > 0 ? 'above' : 'below'} your usual`
  return <Card title={title} value={show(read.average)} note={note} />
}
