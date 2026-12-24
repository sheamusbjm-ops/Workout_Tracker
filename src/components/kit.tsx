// Building blocks of the redesigned screens. Colors and font come from src/theme.css.
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { CoachTip } from '../logic/coach'
import type { Result } from '../logic/compare'
import { fmtResult } from '../logic/fmtResult'
import { commitTyping } from './commitTyping'
import { useRestTimer } from './RestTimer'

export function Screen({ children, dock = 'nav' }: { children: ReactNode; dock?: 'nav' | 'pinned' | 'workout' }) {
  const room = { nav: 'pb-28', pinned: 'pb-56', workout: 'pb-80' }[dock]
  return (
    // Leaving by a link removes the field being typed in before it can save, so save it first.
    <div className="min-h-dvh bg-ink text-base text-soft" onClickCapture={(e) => { if ((e.target as Element).closest('a')) commitTyping() }}>
      <main className={`mx-auto max-w-xl px-5 min-[390px]:px-6 ${dock === 'workout' ? '' : 'pt-safe'} ${room}`}>{children}</main>
    </div>
  )
}

/** A main tab: big serif title, cards underneath. */
export function TabPage({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-ink text-base text-soft">
      <main className="mx-auto max-w-xl px-4 pt-safe pb-28">
        <header className="flex min-h-11 items-center justify-between gap-3 pt-5 pb-3">
          <h1 className="font-title text-4xl font-bold tracking-tight">{title}</h1>
          {action}
        </header>
        {children}
      </main>
    </div>
  )
}

/** Small capitals behind two slashes. */
export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em] text-dim">
      <svg viewBox="0 0 14 12" className="h-3 w-3.5 text-mark" fill="currentColor" aria-hidden><path d="M4 0h3L3 12H0zM11 0h3l-4 12H7z" /></svg>
      {children}
    </p>
  )
}

/** The main card of a tab. */
export function Hero({ children }: { children: ReactNode }) {
  return <section className="rounded-3xl border border-line bg-linear-135 from-hero to-raised p-4 min-[390px]:p-5">{children}</section>
}

export const cardClass = 'rounded-2xl bg-raised p-4'

export function Title({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div className="pt-5 pb-5">
      <h1 className="text-[1.75rem] font-semibold leading-tight">{children}</h1>
      {note && <p className="mt-1.5 text-dim">{note}</p>}
    </div>
  )
}

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="mt-9">
      <div className="flex items-baseline justify-between gap-4 pb-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {aside !== undefined && <span className="text-sm text-dim">{aside}</span>}
      </div>
      {children}
    </section>
  )
}

export function Rows({ children, label }: { children: ReactNode; label?: string }) {
  return <ul aria-label={label} className="divide-y divide-line border-y border-line">{children}</ul>
}

const rowClass = 'flex min-h-13 w-full items-center justify-between gap-4 py-2 text-left'

export function Row({ title, note, value, href, onClick, chevron = false }: {
  title: ReactNode; note?: ReactNode; value?: ReactNode; href?: string; onClick?: () => void; chevron?: boolean
}) {
  const inside = <>
    <span className="min-w-0 flex-1">
      <span className="block">{title}</span>
      {note && <span className="block text-sm text-dim">{note}</span>}
    </span>
    {value !== undefined && <span className="shrink-0 text-right tabular-nums">{value}</span>}
    {chevron && <span aria-hidden className="text-dim">›</span>}
  </>
  return (
    <li>
      {href ? <a href={href} className={`${rowClass} active:bg-raised`}>{inside}</a>
        : onClick ? <button type="button" onClick={onClick} className={`${rowClass} active:bg-raised`}>{inside}</button>
          : <div className={rowClass}>{inside}</div>}
    </li>
  )
}

const actionClass = 'flex min-h-14 w-full items-center justify-center rounded-xl bg-accent px-5 text-lg font-semibold text-on-accent active:brightness-90 disabled:opacity-40'

/** The one key action of a screen. */
export function ActionButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={`${actionClass} ${className}`} {...props} />
}
export function ActionLink({ href, className = '', children }: { href: string; className?: string; children: ReactNode }) {
  return <a href={href} className={`${actionClass} ${className}`}>{children}</a>
}

export function QuietButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={`min-h-11 rounded-lg bg-raised px-4 active:brightness-125 disabled:opacity-40 ${className}`} {...props} />
}

/** Holds the key action in reach above the tab bar, and above the rest timer while it runs. */
export function PinnedAction({ children }: { children: ReactNode }) {
  const resting = useRestTimer().state !== null
  return (
    <div className={`fixed inset-x-0 z-10 bg-ink ${resting ? 'bottom-[calc(8.75rem+env(safe-area-inset-bottom))]' : 'bottom-[calc(4rem+env(safe-area-inset-bottom))]'}`}>
      <div className="mx-auto max-w-xl border-t border-line px-5 py-3 min-[390px]:px-6">{children}</div>
    </div>
  )
}

export function Check({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  )
}

/** A result, or a dash when there is none. */
export function ResultText({ result, assisted = false }: { result: Result | null; assisted?: boolean }) {
  return result ? <>{fmtResult(result, assisted)}</> : <span className="text-dim"><span aria-hidden>–</span><span className="sr-only">none</span></span>
}

/** What the built-in coach noticed, as plain text. */
export function CoachTips({ tips, limit = 4 }: { tips: CoachTip[]; limit?: number }) {
  if (tips.length === 0) return null
  return (
    <Section title="From SHEA">
      <Rows>
        {tips.slice(0, limit).map((t) => <li key={t.id} className="py-3"><p>{t.title}</p><p className="mt-0.5 text-sm text-dim">{t.body}</p></li>)}
      </Rows>
    </Section>
  )
}
