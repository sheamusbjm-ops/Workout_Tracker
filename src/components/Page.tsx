import type { ReactNode } from 'react'

export function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-xl px-4 pt-safe pb-24">
      <h1 className="pt-6 pb-4 text-2xl font-bold">{title}</h1>
      {children}
    </main>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-slate-800 p-4 text-slate-300">{children}</p>
}
