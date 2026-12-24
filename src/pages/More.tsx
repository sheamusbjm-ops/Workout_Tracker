import { Page } from '../components/Page'

const ITEMS = [
  { href: '#/profile', title: 'Your profile', note: 'What SHEA knows about you, units', icon: 'M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.9-3.9 3.9-6 7.5-6s6.6 2.1 7.5 6' },
  { href: '#/exercises', title: 'Exercises', note: 'Your library, form notes, muscles', icon: 'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01' },
  { href: '#/splits', title: 'Split and days', note: 'Edit your program', icon: 'M4 5h16v14H4zM4 10h16M10 10v9' },
  { href: '#/health', title: 'Health data', note: 'Sleep, steps and heart rate from Apple Health', icon: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z' },
  { href: '#/import', title: 'Import from Hevy', note: 'Workouts and measurements CSV', icon: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M4 19h16' },
  { href: '#/settings', title: 'Settings', note: 'Timer, reps, sounds, backup', icon: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4' },
]

export function More() {
  return (
    <Page title="More">
      <ul className="divide-y divide-zinc-800/70 overflow-hidden rounded-2xl bg-zinc-900">
        {ITEMS.map((it) => (
          <li key={it.href}>
            <a href={it.href} className="flex min-h-16 items-center gap-4 px-4 active:bg-zinc-800">
              <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-zinc-300" fill="none" stroke="currentColor" strokeWidth={1.7}
                strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={it.icon} /></svg>
              <span className="flex-1">
                <span className="block font-medium">{it.title}</span>
                <span className="block text-sm text-zinc-400">{it.note}</span>
              </span>
              <span className="text-zinc-500" aria-hidden>›</span>
            </a>
          </li>
        ))}
      </ul>
    </Page>
  )
}
