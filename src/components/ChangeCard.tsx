import { useState } from 'react'
import { acceptChange, skipChange, undoChange } from '../db/coach'
import type { CoachChange } from '../db/types'
import { changeEffect } from '../logic/coachChanges'
import { DAY_MS } from '../logic/coachData'
import { Button } from './ui'

/** One suggested change or plan. Nothing happens until the button is tapped. */
export function ChangeCard({ change: c, now }: { change: CoachChange; now: number }) {
  const [outdated, setOutdated] = useState(false)
  const [busy, setBusy] = useState(false)
  const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f() } finally { setBusy(false) } }
  const plan = c.change.kind === 'plan', food = c.change.kind === 'food'
  const canUndo = !plan && c.status === 'accepted' && (c.decided_at ?? 0) > now - 14 * DAY_MS

  return (
    <section className={`rounded-2xl border p-4 ${c.status === 'proposed' ? 'border-line bg-raised' : 'border-line bg-raised/50'}`}>
      <h3 className="font-semibold">{c.title}</h3>
      <p className="mt-1 text-sm text-dim">{c.reason}</p>
      {c.status === 'proposed' && !outdated && (
        <div className="mt-3 flex gap-2">
          <Button variant="primary" className="flex-1" disabled={busy}
            onClick={() => run(async () => { if ((await acceptChange(c.id)) === 'outdated') setOutdated(true) })}>{plan ? 'Start this plan' : food ? 'Use the new target' : 'Make this change'}</Button>
          <Button disabled={busy} onClick={() => run(() => skipChange(c.id))}>Not now</Button>
        </div>
      )}
      {outdated && <p role="status" className="mt-3 text-sm text-soft">Your {food ? 'target' : 'routine'} has changed since I suggested this, so I left it alone.</p>}
      {c.status === 'accepted' && (
        <div className="mt-3 flex items-center gap-3 border-t border-line pt-3 text-sm">
          <p role="status" className="flex-1"><strong className="font-semibold">Done.</strong> <span className="text-soft">{changeEffect(c.change)}</span></p>
          {plan && <a href="#/coach/plan" className="flex min-h-11 items-center px-2 text-soft underline underline-offset-4">Open it</a>}
          {canUndo && <button type="button" disabled={busy} className="min-h-11 px-2 text-soft" onClick={() => run(() => undoChange(c.id))}>Undo</button>}
        </div>
      )}
      {c.status === 'skipped' && <p role="status" className="mt-3 text-sm text-dim">{plan ? 'Skipped.' : food ? 'Skipped. Your target stays as it was.' : 'Skipped. Your routine stays as it was.'}</p>}
      {c.status === 'undone' && <p role="status" className="mt-3 text-sm text-dim">{plan ? 'This plan was stopped.' : 'Undone.'}</p>}
    </section>
  )
}
