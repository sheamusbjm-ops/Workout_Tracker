import { useEffect, useState } from 'react'
import { Page } from '../components/Page'
import { requestPersistentStorage } from '../db/storage'

export function Settings() {
  const [persisted, setPersisted] = useState<boolean | null>(null)
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(false))
  }, [])

  return (
    <Page title="Settings">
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
