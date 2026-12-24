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

/** This week in a sentence, with the last workout. */
export function weekLine(done: number, goal: number | null, last: { title: string; ago: string } | null): string {
  const week = goal ? `${done} of ${goal} ${goal === 1 ? 'workout' : 'workouts'} this week.` : `${done} ${done === 1 ? 'workout' : 'workouts'} this week.`
  return last ? `${week} Last one was ${last.title}, ${last.ago}.` : week
}
