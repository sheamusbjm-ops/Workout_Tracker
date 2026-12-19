/**
 * Small movement graphics for the lifts Shea does most often (from the Hevy history).
 * Only these are covered on purpose; anything else gets no icon.
 */
export type IconKey =
  | 'pulldown' | 'raise' | 'fly' | 'incline' | 'press' | 'triceps' | 'squat'
  | 'curl' | 'shrug' | 'crunch' | 'row' | 'legcurl' | 'legext' | 'hinge'

const RULES: [RegExp, IconKey][] = [
  [/straight arm pulldown|lat pulldown/, 'pulldown'],
  [/lateral raise/, 'raise'],
  [/butterfly|pec deck/, 'fly'],
  [/incline (bench|chest) press/, 'incline'],
  [/shoulder press|overhead press \(smith/, 'press'],
  [/overhead triceps extension|triceps? pushdown|jm press/, 'triceps'],
  [/hack squat|leg press/, 'squat'],
  [/hammer curl|preacher curl|incline curl|reverse curl/, 'curl'],
  [/shrug/, 'shrug'],
  [/crunch/, 'crunch'],
  [/seated cable row|iso-lateral row|t bar row/, 'row'],
  [/romanian deadlift/, 'hinge'],
  [/leg extension/, 'legext'],
]

export function exerciseIcon(name: string): IconKey | null {
  const n = name.toLowerCase()
  // leg curls are their own thing, not arm curls
  if (/seated leg curl|lying leg curl/.test(n)) return 'legcurl'
  for (const [re, key] of RULES) if (re.test(n)) return key
  return null
}
