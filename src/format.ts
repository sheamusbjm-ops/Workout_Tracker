export function fmtWeight(w: number | null): string {
  if (w === null) return 'BW'
  return String(Math.round(w * 1000) / 1000)
}

export function fmtDuration(ms: number): string {
  const mins = Math.max(0, Math.round(ms / 60000))
  const h = Math.floor(mins / 60)
  return h > 0 ? `${h}h ${mins % 60}m` : `${mins}m`
}

export function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}
