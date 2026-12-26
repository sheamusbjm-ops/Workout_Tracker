import { useEffect, useRef } from 'react'
import { ActionButton } from '../components/kit'
import { station, STATION_RULES, type Award } from '../logic/stations'
import { Medal } from './parts'
import './stations.css'

const tierOf = (medal: Award) => STATION_RULES.tiers.find((t) => t.id === medal.tier)!

/** New medals, all in one window: the first visit can bring several. */
export function MedalReveal({ medals, onDone }: { medals: readonly Award[]; onDone: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal() }, [])
  const [first] = medals, one = medals.length === 1
  return (
    <dialog ref={dialog} aria-labelledby="medal-name" onCancel={(e) => { e.preventDefault(); onDone() }}
      className="m-auto w-[min(20rem,calc(100vw-2.5rem))] overflow-hidden rounded-2xl bg-raised p-6 text-center text-soft backdrop:bg-black/70">
      {one && (
        <div className="medal-burst relative flex justify-center py-5">
          <Medal tier={tierOf(first).id} earned scale={3} />
          {Array.from({ length: 14 }, (_, i) => <i key={i} aria-hidden style={{ '--turn': `${(i * 360) / 14}deg` } as React.CSSProperties} />)}
        </div>
      )}
      <p className="mt-2 text-dim">{one ? 'New medal' : 'New medals'}</p>
      <h2 id="medal-name" className="text-2xl font-semibold">{one ? `${tierOf(first).name}: ${station(first.station)!.name}` : `You earned ${medals.length}`}</h2>
      {!one && (
        <ul className="mt-4 grid max-h-[50dvh] grid-cols-2 gap-x-2 gap-y-4 overflow-y-auto text-sm">
          {medals.map((m) => <li key={m.key} className="flex flex-col items-center gap-1"><Medal tier={tierOf(m).id} earned /><span>{tierOf(m).name}</span><span className="text-dim">{station(m.station)!.name}</span></li>)}
        </ul>
      )}
      <p className="mt-1 mb-6">{one ? 'It’s yours to keep.' : <span className="mt-3 block">They’re yours to keep.</span>}</p>
      <ActionButton onClick={onDone}>Nice</ActionButton>
    </dialog>
  )
}
