import { useEffect, useRef } from 'react'
import { ActionButton } from '../../components/kit'
import { station, STATION_RULES, type Award } from '../../logic/stations'
import { Medal } from './parts'
import './stations.css'

/** A new medal, one at a time. */
export function MedalReveal({ medal, more, onNext }: { medal: Award; more: boolean; onNext: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal() }, [])
  const tier = STATION_RULES.tiers.find((t) => t.id === medal.tier)!
  return (
    <dialog ref={dialog} aria-labelledby="medal-name" onCancel={(e) => { e.preventDefault(); onNext() }}
      className="m-auto w-[min(20rem,calc(100vw-2.5rem))] overflow-hidden rounded-2xl bg-raised p-6 text-center text-soft backdrop:bg-black/70">
      <div key={medal.key} className="medal-burst relative flex justify-center py-5">
        <Medal tier={tier.id} earned scale={3} />
        {Array.from({ length: 14 }, (_, i) => <i key={i} aria-hidden style={{ '--turn': `${(i * 360) / 14}deg` } as React.CSSProperties} />)}
      </div>
      <p className="mt-2 text-dim">New medal</p>
      <h2 id="medal-name" className="text-2xl font-semibold">{tier.name}: {station(medal.station)!.name}</h2>
      <p className="mt-1 mb-6">It’s yours to keep.</p>
      <ActionButton onClick={onNext}>{more ? 'Next medal' : 'Nice'}</ActionButton>
    </dialog>
  )
}
