// Short lines on the Train home screen.

const list = (names: readonly string[]) => new Intl.ListFormat('en', { type: 'conjunction' }).format(names).replace(/, and /, ' and ')

/** Is this day's work recovered? `muscles` = what the day trains, with recovery in percent. */
export function readyLine(muscles: readonly { name: string; recovery: number }[]): string {
  const tired = muscles.filter((m) => m.recovery < 70)
  if (tired.length > 0) return `Still recovering: ${tired.map((m) => `${m.name} ${m.recovery}%`).join(', ')}`
  if (muscles.length === 0) return ''
  if (muscles.length > 3) return 'Everything this day hits is recovered.'
  const names = list(muscles.map((m) => m.name.toLowerCase()))
  // Muscle names are plural (triceps, quads) except a few.
  const one = muscles.length === 1 && !/s$/i.test(muscles[0].name)
  return `${names[0].toUpperCase()}${names.slice(1)} ${one ? 'is' : 'are'} ready.`
}

/** The third tile: how long since the last workout. */
export function sinceTile(daysAgo: string | null): { value: string; label: string } {
  if (daysAgo === null) return { value: '–', label: 'since last workout' }
  if (daysAgo === 'today') return { value: 'Today', label: 'last workout' }
  return { value: daysAgo === 'yesterday' ? '1 day' : daysAgo.replace(' ago', ''), label: 'since last workout' }
}

/** Two letters for an exercise that has no drawing. */
export const initials = (name: string) => name.split(/\s+/).filter((w) => /^[a-z]/i.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join('')
