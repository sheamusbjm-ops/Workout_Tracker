import { HEALTH_NOTE } from '../logic/legal'

/** Apple asks health apps to remind people to check with a doctor. */
export function HealthNote({ className = '' }: { className?: string }) {
  return <p className={`text-xs text-dim ${className}`}>{HEALTH_NOTE}</p>
}
