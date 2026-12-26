import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { backupFileName, exportBackup, exportCsv, restoreBackup, workoutsSinceBackup } from '../db/backup'
import { setSetting, useSettings } from '../db/settings'
import { saveFile } from '../download'
import { fmtDate, plural } from '../format'
import { QuietButton } from './kit'
import { Button } from './ui'

export async function backupNow(): Promise<boolean> {
  const json = JSON.stringify(await exportBackup())
  const r = await saveFile(backupFileName('json'), 'application/json', json)
  if (r !== 'cancelled') await setSetting('lastBackupAt', Date.now())
  return r !== 'cancelled'
}

/** The safety copy: make one, or put one back. */
export function BackupPanel() {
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
    <div className="mt-1 space-y-3">
      <p className="text-soft">Everything is saved on this device. It does not sync between phones, so export a backup regularly.</p>
      <p className="text-sm text-soft">
        {settings.lastBackupAt ? `Last backup ${fmtDate(settings.lastBackupAt)}` : 'Never backed up'}
        {since !== undefined && since > 0 && ` · ${plural(since, 'workout')} since`}
      </p>
      <Button variant="primary" className="w-full" onClick={async () => { if (await backupNow()) setMsg('Backup saved.') }}>
        Back up now (JSON)
      </Button>
      <Button className="w-full" onClick={() => fileRef.current?.click()}>Restore backup</Button>
      <input ref={fileRef} type="file" accept="application/json,.json" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void restore(f) }} />
      {msg && <p role="status" className="text-sm text-soft">{msg}</p>}
    </div>
  )
}

export function TransferPanel() {
  return (
    <div className="mt-1 space-y-3">
      <p className="text-dim">Bring in workouts and measurements from Hevy, or save your sets as a spreadsheet file.</p>
      <a href="#/import" className="flex min-h-12 w-full items-center justify-center rounded-xl bg-control px-4 active:bg-line">Import from Hevy</a>
      <Button className="w-full" onClick={async () => { await saveFile(backupFileName('csv'), 'text/csv', await exportCsv()) }}>Export CSV</Button>
    </div>
  )
}

/** Banner on the Train screen once enough workouts have piled up since the last backup. */
export function BackupPrompt() {
  const settings = useSettings()
  const since = useLiveQuery(() => workoutsSinceBackup(settings.lastBackupAt), [settings.lastBackupAt])
  if (since === undefined || since < settings.backupEvery) return null
  return (
    <div className="mt-3 rounded-2xl bg-raised p-4 text-soft">
      <p>
        {plural(since, 'workout')} since your last backup. Your data is saved on this phone, not in the cloud, so save a copy.
      </p>
      <QuietButton className="mt-3 w-full !bg-line" onClick={backupNow}>Back up now</QuietButton>
    </div>
  )
}
