import type { ReactNode } from 'react'

export function Page({ title, back, action, children }: {
  title: ReactNode; back?: ReactNode; action?: ReactNode; children: ReactNode
}) {
  return (
    <main className="mx-auto max-w-xl px-4 pt-safe pb-28">
      {back && <div className="pt-3">{back}</div>}
      <div className={`flex items-center justify-between gap-3 pb-4 ${back ? 'pt-1' : 'pt-6'}`}>
        <h1 className="text-2xl font-bold">{title}</h1>
        {action}
      </div>
      {children}
    </main>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-zinc-900 p-4 text-zinc-300">{children}</p>
}
