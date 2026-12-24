/** Chart colors, from the picked theme. The second series is a fixed blue (validated against the dark cards). */
export const CHART = {
  series: ['var(--color-mark)', '#3987e5'],
  grid: 'var(--color-line)',
  axis: '#52525b',
  text: 'var(--color-dim)',
  tooltip: { background: 'var(--color-control)', border: '1px solid #52525b', borderRadius: 8, color: 'var(--color-soft)' },
} as const
