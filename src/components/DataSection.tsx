import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { backupFileName, exportBackup, exportCsv, restoreBackup, workoutsSinceBackup } from '../db/backup'
import { setSetting, useSettings } from '../db/settings'
import { saveFile } from '../download'
import { fmtDate, plural } from '../format'
import { Button } from './ui'

export async function backupNow(): Promise<boolean> {
  const json = JSON.stringify(await exportBackup())
  const r = await saveFile(backupFileName('json'), 'application/json', json)
  if (r !== 'cancelled') await setSetting('lastBackupAt', Date.now())
  return r !== 'cancelled'
}

export function DataSection() {
  const settings = useSettings()
  const since = useLiveQuery(() => workoutsSinceBackup(settings.lastBackupAt), [settings.lastBackupAt])
  const [msg, setMsg] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  async function restore(file: File) {
    try {
      const data = JSON.parse(await file.text())
      if (!confirm('Restoring replaces ALL data on this device with the backup. Continue?')) return
      const r = await restoreBackup(data)
      setMsg(`Restored ${plural(r.workouts, 'workout')}.`)
    } catch (e) { setMsg((e as Error).message) }
  }

  return (
    <section className="mb-4 space-y-3 rounded-xl bg-zinc-900 p-4">
      <h2 className="text-lg font-semibold">Backup and export</h2>
      <p className="text-sm text-zinc-300">
        {settings.lastBackupAt ? `Last backup ${fmtDate(settings.lastBackupAt)}` : 'Never backed up'}
        {since !== undefined && since > 0 && ` · ${plural(since, 'workout')} since`}
      </p>
      <Button variant="primary" className="w-full" onClick={async () => { if (await backupNow()) setMsg('Backup saved.') }}>
        Back up now (JSON)
      </Button>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={async () => { await saveFile(backupFileName('csv'), 'text/csv', await exportCsv()) }}>Export CSV</Button>
        <Button onClick={() => fileRef.current?.click()}>Restore backup</Button>
      </div>
      <input ref={fileRef} type="file" accept="application/json,.json" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void restore(f) }} />
      <a href="#/import" className="flex min-h-12 items-center justify-center rounded-xl bg-zinc-800">Import from Hevy (CSV)</a>
      <div className="flex gap-2 text-sm">
        <a href="#/exercises/unmapped" className="flex-1 rounded-lg bg-zinc-950 p-2 text-center">Unmapped exercises</a>
        <a href="#/exercises/merge" className="flex-1 rounded-lg bg-zinc-950 p-2 text-center">Merge exercises</a>
      </div>
      {msg && <p role="status" className="text-sm text-amber-100">{msg}</p>}
    </section>
  )
}

/** Banner on the Train screen once enough workouts have piled up since the last backup. */
export function BackupPrompt() {
  const settings = useSettings()
  const since = useLiveQuery(() => workoutsSinceBackup(settings.lastBackupAt), [settings.lastBackupAt])
  if (since === undefined || since < settings.backupEvery) return null
  return (
    <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
      <p className="text-amber-200">
        {plural(since, 'workout')} since your last backup. Your data is saved on this phone, not in the cloud, so save a copy.
      </p>
      <Button variant="primary" className="mt-3 w-full" onClick={backupNow}>Back up now</Button>
    </div>
  )
}
