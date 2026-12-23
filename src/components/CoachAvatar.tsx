/** Placeholder. The illustrated coach replaces this file's contents and keeps the same props. */
export function CoachAvatar({ size = 40, className = '' }: { size?: number; className?: string }) {
  return (
    <span role="img" aria-label="SHEA" style={{ width: size, height: size, fontSize: size * 0.5 }}
      className={`flex shrink-0 items-center justify-center rounded-full bg-zinc-100 font-serif font-semibold text-zinc-950 ${className}`}>
      S
    </span>
  )
}
