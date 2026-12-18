import { useEffect, useState } from 'react'
import { Page } from '../components/Page'
import { requestPersistentStorage } from '../db/storage'
import { setSetting, useSettings } from '../db/settings'
import { MiniStepper } from '../components/ui'

export function Settings() {
  const settings = useSettings()
  const [persisted, setPersisted] = useState<boolean | null>(null)
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(false))
  }, [])

  return (
    <Page title="Settings">
      <section className="mb-4 space-y-3 rounded-xl bg-slate-800 p-4">
        <h2 className="text-lg font-semibold">Training</h2>
        <div className="flex items-center justify-between gap-2">
          <span>Default rest <span className="text-sm text-slate-400">(seconds)</span></span>
          <MiniStepper label="default rest" min={15} max={600} value={settings.defaultRest}
            onChange={(v) => setSetting('defaultRest', v)} />
        </div>
        <p className="-mt-2 text-xs text-slate-400">Tap ± to change by 1; type a custom rest per exercise in the Exercises tab.</p>
        <div className="flex items-center justify-between gap-2">
          <span>Warn above <span className="text-sm text-slate-400">(reps)</span></span>
          <MiniStepper label="rep warning limit" min={1} max={50} value={settings.highRepLimit}
            onChange={(v) => setSetting('highRepLimit', v)} />
        </div>
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" className="h-6 w-6 accent-green-500" checked={settings.restSound}
            onChange={(e) => setSetting('restSound', e.target.checked)} />
          Beep when rest ends
        </label>
      </section>
      <section className="space-y-3 rounded-xl bg-slate-800 p-4">
        <h2 className="text-lg font-semibold">Your data</h2>
        <p className="text-slate-300">
          Everything is stored only on this device. It does not sync between phones, so export a
          backup regularly.
        </p>
        <p className="text-slate-300">
          Storage protection:{' '}
          <strong>{persisted === null ? 'checking…' : persisted ? 'on' : 'off'}</strong>
        </p>
        {persisted === false && (
          <button
            type="button"
            className="min-h-12 rounded-lg bg-slate-700 px-4"
            onClick={async () => setPersisted(await requestPersistentStorage())}
          >
            Protect my data
          </button>
        )}
        <p className="text-sm text-slate-400">
          On iPhone, add the app to your Home Screen (Share → Add to Home Screen) so Safari keeps
          your data.
        </p>
      </section>
    </Page>
  )
}
