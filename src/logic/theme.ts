// How SHEA looks: the color themes and the Train layouts people can pick in Settings.
// The colors themselves are in src/theme.css; `page` here must match --color-ink there.

export type ThemeId = 'iron' | 'chalk' | 'fieldhouse'
export type TrainLayout = 'overview' | 'list'

export const THEMES: readonly { id: ThemeId; name: string; note: string; page: string }[] = [
  { id: 'iron', name: 'Iron red', note: 'Black with a red button', page: '#0e0e10' },
  { id: 'chalk', name: 'Chalk', note: 'Cool gray with a white button', page: '#08090b' },
  { id: 'fieldhouse', name: 'Fieldhouse', note: 'Green-black, cream and dark red', page: '#0e100f' },
]

export const TRAIN_LAYOUTS: readonly { id: TrainLayout; name: string; note: string }[] = [
  { id: 'overview', name: 'Overview', note: 'Next workout, streak, week and recovery map' },
  { id: 'list', name: 'Exercise list', note: 'Every exercise with your last numbers' },
]

/** A saved choice this version doesn't know (say, from a newer backup) falls back to the default. */
export const themeOf = (saved: unknown) => THEMES.find((t) => t.id === saved) ?? THEMES[0]
export const layoutOf = (saved: unknown) => TRAIN_LAYOUTS.find((l) => l.id === saved) ?? TRAIN_LAYOUTS[0]

/** My Gym keeps its own look whatever the theme is. */
export const themeForRoute = (route: string, saved: unknown) => (route.split('/')[1] === 'gym' ? THEMES[0] : themeOf(saved))
