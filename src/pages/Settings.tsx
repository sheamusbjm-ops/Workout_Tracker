import { useEffect, useState } from 'react'
import { Page } from '../components/Page'
import { requestPersistentStorage } from '../db/storage'
import { useActiveProfile } from '../db/profile'
import { setSetting, useSettings, type AppSettings } from '../db/settings'
import { BackLink, MiniStepper } from '../components/ui'
import { FeatureSection, LookSection } from '../components/LookSection'
import { DataSection } from '../components/DataSection'
import { ReminderSection } from '../components/ReminderSection'

function Chips({ label, k, options }: { label: string; k: keyof AppSettings; options: number[] }) {
  const settings = useSettings()
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm">{label}</span>
      <div className="flex gap-1">
        {options.map((v) => (
          <button key={v} type="button" aria-pressed={settings[k] === v}
            className={`h-11 min-w-11 rounded-lg px-2 text-sm ${settings[k] === v ? 'bg-soft text-ink' : 'bg-control'}`}
            onClick={() => setSetting(k, v as never)}>{v}</button>
        ))}
      </div>
    </div>
  )
}

export function Settings() {
  const settings = useSettings()
  const unit = useActiveProfile()?.unit ?? 'lb'
  const [persisted, setPersisted] = useState<boolean | null>(null)
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(false))
  }, [])

  return (
    <Page title="Settings" back={<BackLink href="#/more">More</BackLink>}>
      <LookSection />
      <FeatureSection />
      <section className="mb-4 space-y-3 rounded-xl bg-raised p-4">
        <h2 className="text-lg font-semibold">Training</h2>
        <div className="flex items-center justify-between gap-2">
          <span>Default rest <span className="text-sm text-dim">(seconds)</span></span>
          <MiniStepper label="default rest" min={15} max={600} value={settings.defaultRest}
            onChange={(v) => setSetting('defaultRest', v)} />
        </div>
        <p className="-mt-2 text-xs text-dim">Tap ± to change by 1; type a custom rest per exercise in the Exercises tab.</p>
        <div className="flex items-center justify-between gap-2">
          <span>Warn above <span className="text-sm text-dim">(reps)</span></span>
          <MiniStepper label="rep warning limit" min={1} max={50} value={settings.highRepLimit}
            onChange={(v) => setSetting('highRepLimit', v)} />
        </div>
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" className="h-6 w-6 accent-accent" checked={settings.restSound}
            onChange={(e) => setSetting('restSound', e.target.checked)} />
          Beep when rest ends
        </label>
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" className="h-6 w-6 accent-accent" checked={settings.setSound}
            onChange={(e) => setSetting('setSound', e.target.checked)} />
          Ding when you tick off a set
        </label>
        <details className="group">
          <summary className="flex min-h-12 cursor-pointer items-center justify-between text-soft">Fine-tuning <span aria-hidden className="text-dim transition-transform group-open:rotate-90">›</span></summary>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <span className="block">Progression increase <span className="text-sm text-dim">({unit})</span></span>
              {unit === 'lb' ? <>
                <Chips label="Upper body" k="incUpperLb" options={[2.5, 5, 10]} />
                <Chips label="Lower body" k="incLowerLb" options={[5, 10, 20]} />
              </> : <>
                <Chips label="Upper body" k="incUpperKg" options={[1, 2.5, 5]} />
                <Chips label="Lower body" k="incLowerKg" options={[2.5, 5, 10]} />
              </>}
              <p className="text-xs text-dim">Suggested when every working set last time hit the top of the rep range.</p>
            </div>
            {unit === 'lb'
              ? <Chips label="Weight buttons, lb" k="stepLb" options={[1, 2.5, 5]} />
              : <Chips label="Weight buttons, kg" k="stepKg" options={[0.5, 1, 1.25, 2.5]} />}
            <div>
              <span className="block">Secondary muscles count as</span>
              <div className="mt-1 grid grid-cols-5 gap-1">
                {[0, 0.25, 0.5, 0.75, 1].map((v) => (
                  <button key={v} type="button" aria-pressed={settings.secondaryWeight === v}
                    className={`h-11 rounded-lg ${settings.secondaryWeight === v ? 'bg-soft text-ink' : 'bg-control'}`}
                    onClick={() => setSetting('secondaryWeight', v)}>{v}</button>
                ))}
              </div>
              <p className="mt-1 text-xs text-dim">of a set in weekly sets.</p>
            </div>
          </div>
        </details>
      </section>
      <DataSection />
      <ReminderSection />
      <section className="space-y-3 rounded-xl bg-raised p-4">
        <h2 className="text-lg font-semibold">Your data</h2>
        <p className="text-soft">
          Everything is saved on this device. It does not sync between phones, so export a
          backup regularly.
        </p>
        <p className="text-soft">
          Storage protection:{' '}
          <strong>{persisted === null ? 'checking…' : persisted ? 'on' : 'off'}</strong>
        </p>
        {persisted === false && (
          <button
            type="button"
            className="min-h-12 rounded-lg bg-control px-4"
            onClick={async () => setPersisted(await requestPersistentStorage())}
          >
            Protect my data
          </button>
        )}
        <p className="text-sm text-dim">
          On iPhone, add the app to your Home Screen (Share → Add to Home Screen) so Safari keeps
          your data.
        </p>
      </section>
    </Page>
  )
}
