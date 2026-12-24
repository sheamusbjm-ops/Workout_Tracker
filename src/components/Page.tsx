import type { ReactNode } from 'react'

/** A main tab with its big serif title, or a page under one, with a link back. */
export function Page({ title, back, action, children }: {
  title: ReactNode; back?: ReactNode; action?: ReactNode; children: ReactNode
}) {
  return (
    <main className="mx-auto min-h-dvh max-w-xl px-4 pt-safe pb-28">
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
