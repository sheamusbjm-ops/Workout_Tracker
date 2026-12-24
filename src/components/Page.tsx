import type { ReactNode } from 'react'
import { useRestTimer } from './RestTimer'

/** A main tab with its big serif title, or a page under one, with a link back. */
export function Page({ title, back, action, children }: {
  title: ReactNode; back?: ReactNode; action?: ReactNode; children: ReactNode
}) {
  // The rest timer floats over the bottom of the page, so leave room to scroll past it.
  const resting = useRestTimer().state !== null
  return (
    <main className={`mx-auto min-h-dvh max-w-xl px-4 pt-safe ${resting ? 'pb-48' : 'pb-28'}`}>
      {back && <div className="pt-3">{back}</div>}
      <header className={`flex min-h-11 items-center justify-between gap-3 ${back ? 'pb-4' : 'pt-5 pb-3'}`}>
        <h1 className={`min-w-0 break-words font-title font-bold tracking-tight ${back ? 'text-3xl' : 'text-4xl'}`}>{title}</h1>
        {action}
      </header>
      {children}
    </main>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-raised p-4 text-soft">{children}</p>
}
