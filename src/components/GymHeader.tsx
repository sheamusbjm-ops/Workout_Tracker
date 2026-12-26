import coinArt from '../assets/gym/coin.webp'

export function Coins({ n, className = '' }: { n: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 align-middle tabular-nums ${className}`}>
      <img src={coinArt} alt="" width={24} height={25} className="[image-rendering:pixelated]" />
      {n.toLocaleString()}<span className="sr-only"> {n === 1 ? 'coin' : 'coins'}</span>
    </span>
  )
}

/** Back, title and coin balance: the header of every My Gym screen. The balance shows nowhere else in the app. */
export function GymHeader({ back, backLabel, coins }: { back: string; backLabel: string; coins: number | undefined }) {
  return (
    <header className="grid min-h-14 grid-cols-[1fr_auto_1fr] items-center pt-3 pb-2">
      <a href={back} aria-label={backLabel} className="-ml-3 flex h-11 w-11 items-center justify-center">
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
      </a>
      <span className="text-lg font-semibold">My Gym</span>
      <span className="justify-self-end">{coins !== undefined && <Coins n={coins} className="text-lg font-semibold" />}</span>
    </header>
  )
}
