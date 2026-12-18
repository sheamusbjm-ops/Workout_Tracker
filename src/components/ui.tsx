import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'
const variants: Record<Variant, string> = {
  primary: 'bg-green-500 text-slate-950 font-semibold active:bg-green-600',
  secondary: 'bg-slate-700 text-slate-100 active:bg-slate-600',
  danger: 'bg-red-600/90 text-white active:bg-red-700',
  ghost: 'text-slate-300 active:bg-slate-800',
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
      className={`min-h-12 w-full rounded-xl bg-slate-800 px-4 text-base text-slate-100 placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-green-500 ${className}`}
      {...props}
    />
  )
}

export function Label({ children }: { children: ReactNode }) {
  return <span className="mb-1 block text-sm text-slate-400">{children}</span>
}

/** Compact - value + control for small integers (sets, reps). */
export function MiniStepper({
  value, onChange, min = 0, max = 999, label,
}: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string }) {
  return (
    <div className="flex items-center gap-1" aria-label={label}>
      <button type="button" aria-label={`decrease ${label}`}
        className="h-10 w-10 rounded-lg bg-slate-700 text-xl active:bg-slate-600"
        onClick={() => onChange(Math.max(min, value - 1))}>−</button>
      <span className="w-8 text-center tabular-nums">{value}</span>
      <button type="button" aria-label={`increase ${label}`}
        className="h-10 w-10 rounded-lg bg-slate-700 text-xl active:bg-slate-600"
        onClick={() => onChange(Math.min(max, value + 1))}>+</button>
    </div>
  )
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} className="inline-block py-2 text-green-400">‹ {children}</a>
}
