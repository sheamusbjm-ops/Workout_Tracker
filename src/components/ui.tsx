import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'
const variants: Record<Variant, string> = {
  primary: 'bg-zinc-100 text-zinc-950 font-semibold active:bg-zinc-300',
  secondary: 'bg-zinc-800 text-zinc-100 active:bg-zinc-700',
  danger: 'bg-red-600/90 text-white active:bg-red-700',
  ghost: 'text-zinc-300 active:bg-zinc-900',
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
      className={`min-h-12 w-full rounded-xl bg-zinc-900 px-4 text-base text-zinc-100 placeholder:text-zinc-500 outline-none focus:ring-2 focus:ring-zinc-400 ${className}`}
      {...props}
    />
  )
}

export function Label({ children }: { children: ReactNode }) {
  return <span className="mb-1 block text-sm text-zinc-400">{children}</span>
}

/** Compact - value + control for small integers (sets, reps). */
export function MiniStepper({
  value, onChange, min = 0, max = 999, label,
}: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string }) {
  return (
    <div className="flex items-center gap-1" aria-label={label}>
      <button type="button" aria-label={`decrease ${label}`}
        className="h-10 w-10 rounded-lg bg-zinc-800 text-xl active:bg-zinc-700"
        onClick={() => onChange(Math.max(min, value - 1))}>−</button>
      <span className="w-8 text-center tabular-nums">{value}</span>
      <button type="button" aria-label={`increase ${label}`}
        className="h-10 w-10 rounded-lg bg-zinc-800 text-xl active:bg-zinc-700"
        onClick={() => onChange(Math.min(max, value + 1))}>+</button>
    </div>
  )
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} className="inline-block py-2 text-amber-200">‹ {children}</a>
}
