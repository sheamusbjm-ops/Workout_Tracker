// The words and numbers behind the Settings screen: search, the value shown on a row, and reading a typed number.

/** Does a setting fit what was typed? Every word has to appear in its name or its extra words. */
export function fitsSearch(setting: { name: string; words: string }, typed: string): boolean {
  const text = `${setting.name} ${setting.words}`.toLowerCase()
  return typed.toLowerCase().split(/\s+/).every((word) => text.includes(word))
}

/** 90 reads as 1:30. */
export const restLabel = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export function soundsLabel(s: { restSound: boolean; setSound: boolean }): string {
  if (s.restSound && s.setSound) return 'On'
  return s.restSound ? 'Rest only' : s.setSound ? 'Sets only' : 'Off'
}

export function featuresLabel(s: { showGym: boolean; showCoach: boolean }): string {
  if (s.showGym && s.showCoach) return 'Everything on'
  return s.showCoach ? 'My Gym off' : s.showGym ? 'Coach off' : 'Both off'
}

/** A whole number within the limits, or null when it can't be used. Nothing is rounded or cut to fit. */
export function readWhole(typed: string, min: number, max: number): number | null {
  const text = typed.trim()
  if (!/^\d+$/.test(text)) return null
  const n = Number(text)
  return n >= min && n <= max ? n : null
}
