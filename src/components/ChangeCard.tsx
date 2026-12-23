import { useState } from 'react'
import { acceptChange, skipChange, undoChange } from '../db/coach'
import type { CoachChange } from '../db/types'
import { changeEffect } from '../logic/coachChanges'
import { DAY_MS } from '../logic/coachData'
import { Button } from './ui'

/** One suggested routine change. Nothing happens to the routine until "Make this change" is tapped. */
export function ChangeCard({ change: c, now }: { change: CoachChange; now: number }) {
  const [outdated, setOutdated] = useState(false)
  const [busy, setBusy] = useState(false)
  const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f() } finally { setBusy(false) } }
  const canUndo = c.status === 'accepted' && (c.decided_at ?? 0) > now - 14 * DAY_MS

  return (
    <section className={`rounded-2xl border p-4 ${c.status === 'proposed' ? 'border-zinc-700 bg-zinc-900' : 'border-zinc-800 bg-zinc-900/50'}`}>
      <h3 className="font-semibold">{c.title}</h3>
      <p className="mt-1 text-sm text-zinc-400">{c.reason}</p>
      {c.status === 'proposed' && !outdated && (
        <div className="mt-3 flex gap-2">
          <Button variant="primary" className="flex-1" disabled={busy}
            onClick={() => run(async () => { if ((await acceptChange(c.id)) === 'outdated') setOutdated(true) })}>Make this change</Button>
          <Button disabled={busy} onClick={() => run(() => skipChange(c.id))}>Not now</Button>
        </div>
      )}
      {outdated && <p role="status" className="mt-3 text-sm text-zinc-300">Your routine has changed since I suggested this, so I left it alone.</p>}
      {c.status === 'accepted' && (
        <div className="mt-3 flex items-center gap-3 border-t border-zinc-800 pt-3 text-sm">
          <p role="status" className="flex-1"><strong className="font-semibold">Done.</strong> <span className="text-zinc-300">{changeEffect(c.change)}</span></p>
          {canUndo && <button type="button" disabled={busy} className="min-h-10 px-2 text-amber-200" onClick={() => run(() => undoChange(c.id))}>Undo</button>}
        </div>
      )}
      {c.status === 'skipped' && <p role="status" className="mt-3 text-sm text-zinc-500">Skipped. Your routine stays as it was.</p>}
      {c.status === 'undone' && <p role="status" className="mt-3 text-sm text-zinc-500">Undone.</p>}
    </section>
  )
}
