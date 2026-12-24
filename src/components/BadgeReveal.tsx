import { useEffect, useRef, useState } from 'react'
import { BADGES, type BadgeId } from '../logic/badges'
import { BadgeArt } from './BadgeArt'
import { ActionButton } from './kit'

/** Shows each new badge once, one after the other. */
export function BadgeReveal({ ids }: { ids: readonly BadgeId[] }) {
  const [n, setN] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const badge = BADGES.find((b) => b.id === ids[n])
  const open = badge !== undefined
  useEffect(() => { if (open && !dialog.current?.open) dialog.current?.showModal() }, [open])
  if (!badge) return null
  return (
    <dialog ref={dialog} aria-labelledby="badge-name" onCancel={(e) => { e.preventDefault(); setN(n + 1) }}
      className="m-auto w-[min(20rem,calc(100vw-2.5rem))] rounded-2xl bg-raised p-6 text-center text-soft backdrop:bg-black/70">
      <div className="flex justify-center"><BadgeArt key={badge.id} id={badge.id} size={128} moving /></div>
      <p className="mt-4 text-dim">New badge</p>
      <h2 id="badge-name" className="text-2xl font-semibold">{badge.name}</h2>
      <p className="mt-1 mb-6">{badge.earned}</p>
      <ActionButton onClick={() => setN(n + 1)}>{n < ids.length - 1 ? 'Next badge' : 'Nice'}</ActionButton>
    </dialog>
  )
}
