import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'
const variants: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent font-semibold active:brightness-90',
  secondary: 'bg-control text-soft active:bg-line',
  danger: 'border border-mark text-mark active:bg-control',
  ghost: 'text-soft active:bg-raised',
}

export function Button({
  variant = 'secondary', className = '', ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      className={`min-h-12 rounded-xl px-4 disabled:opacity-40 ${variants[variant]} ${className}`}
      {...props}
    />
  )
}

export function TextInput({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`min-h-12 w-full rounded-xl bg-raised px-4 text-base text-soft placeholder:text-dim outline-none focus:ring-2 focus:ring-dim ${className}`}
      {...props}
    />
  )
}

export function Label({ children }: { children: ReactNode }) {
  return <span className="mb-1 block text-sm text-dim">{children}</span>
}

/** Compact - value + control for small integers (sets, reps). */
export function MiniStepper({
  value, onChange, min = 0, max = 999, label,
}: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string }) {
  return (
    <div className="flex items-center gap-1" aria-label={label}>
      <button type="button" aria-label={`decrease ${label}`}
        className="h-11 w-11 rounded-lg bg-control text-xl active:bg-line"
        onClick={() => onChange(Math.max(min, value - 1))}>−</button>
      <span className="w-8 text-center tabular-nums">{value}</span>
      <button type="button" aria-label={`increase ${label}`}
        className="h-11 w-11 rounded-lg bg-control text-xl active:bg-line"
        onClick={() => onChange(Math.min(max, value + 1))}>+</button>
    </div>
  )
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} className="inline-flex min-h-11 items-center text-dim">‹ {children}</a>
}
