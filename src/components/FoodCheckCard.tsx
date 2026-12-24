import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { acceptProposal, getChanges, skipProposal, undoChange } from '../db/coach'
import { loadSnapshot } from '../db/coachData'
import type { CoachChange } from '../db/types'
import { foodCheck, foodRested, FOOD_KEY } from '../logic/coachFood'
import { changeEffect } from '../logic/coachChanges'
import { CoachAvatar } from './CoachAvatar'
import { Button } from './ui'

function useFoodCheck(now: number) {
  return useLiveQuery(async () => {
    const loaded = await loadSnapshot(now, undefined, 'food')
    if (!loaded) return null
    const changes = (await getChanges(loaded.profileId)).filter((c) => c.key === FOOD_KEY)
    return { profileId: loaded.profileId, check: foodCheck(loaded.snapshot), changes, kcal: loaded.snapshot.nutrition.at(-1)?.target?.kcal }
  }, [now])
}

/** One quiet line on Food, only while a suggestion is waiting. */
export function FoodIdeaLink() {
  const [now] = useState(() => Date.now())
  const data = useFoodCheck(now)
  if (!data?.check.proposal || !foodRested(data.changes, now)) return null
  return (
    <a href="#/food/targets" className="mt-3 flex min-h-13 items-center gap-3 rounded-xl bg-raised px-3 py-2 active:bg-control">
      <CoachAvatar size={32} />
      <span className="flex-1 text-sm">SHEA has an idea for your target</span>
      <span aria-hidden className="text-dim">›</span>
    </a>
  )
}

/** SHEA's look at the current food target: what the scale says, and one small change when it is worth making. */
export function FoodCheckCard() {
  const [now] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)
  const [outdated, setOutdated] = useState(false)
  const data = useFoodCheck(now)
  if (!data || data.check.status === 'none') return null
  const { profileId, check, changes } = data
  const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f() } finally { setBusy(false) } }
  const p = foodRested(changes, now) ? check.proposal : null
  const last = changes.filter((c) => c.status === 'accepted').sort((a, b) => b.decided_at! - a.decided_at!)[0] as CoachChange | undefined
  const undo = last && last.decided_at! > now - 14 * 86_400_000 && last.change.kind === 'food' && last.change.to.kcal === data.kcal
    && check.status !== 'careful' && check.status !== 'low-intake' ? last : null

  return (
    <section aria-label="SHEA on your target" className="mb-4 rounded-2xl border border-line bg-raised p-4">
      <div className="flex items-center gap-3">
        <CoachAvatar size={40} />
        <h2 className="flex-1 font-semibold leading-snug">{undo ? 'Your target changed' : p || check.status !== 'change' ? check.title : 'Keeping your target'}</h2>
      </div>
      {undo ? (
        <div className="mt-3 flex items-center gap-3 text-sm">
          <p role="status" className="flex-1 text-soft">{changeEffect(undo.change)}</p>
          <button type="button" disabled={busy} className="min-h-11 px-2 text-soft underline underline-offset-4" onClick={() => run(() => undoChange(undo.id))}>Undo</button>
        </div>
      ) : (
        <p className="mt-2 text-sm text-soft">{p || check.status !== 'change' ? check.text : 'You passed on my last idea, so I left it alone. I look again two weeks after that.'}</p>
      )}
      {p && !undo && !outdated && (
        <div className="mt-3 flex gap-2">
          <Button variant="primary" className="flex-1" disabled={busy} onClick={() => run(async () => { if ((await acceptProposal(profileId, p)) === 'outdated') setOutdated(true) })}>Use the new target</Button>
          <Button disabled={busy} onClick={() => run(() => skipProposal(profileId, p))}>Not now</Button>
        </div>
      )}
      {outdated && <p role="status" className="mt-3 text-sm text-soft">Your target changed since I looked, so I left it alone.</p>}
    </section>
  )
}
